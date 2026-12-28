"use client";
import { useState, useMemo, useEffect } from "react";
import dynamic from "next/dynamic";
import {
  Plus,
  Pencil,
  Trash2,
  Phone,
  MapPin,
  BookOpen,
  MessageCircle,
  Users,
  UserCheck,
  Ruler,
  Shirt,
} from "lucide-react";
import ConfirmModal from "./ConfirmModal";
import Modal from "./shared/Modal";
import ColumnPicker from "./shared/ColumnPicker";
import { useToast } from "./Toast";
import Pagination from "./shared/Pagination";
import LoadingSpinner from "./shared/LoadingSpinner";
import EmptyState from "./shared/EmptyState";
import FormField, { SearchInput, FormActions } from "./shared/FormField";
import { useCrud } from "../hooks/useCrud";
import { usePagedList } from "../hooks/usePagedList";
import { useVisibleCols } from "../hooks/useVisibleCols";
import { fetchAllRows } from "../utils/pagedQuery";
import { formatDateShort, formatNumber2 } from "../utils/formatters";
import { supabase } from "../lib/supabase";

const PAGE_SIZE = 9;

// Ledger dialog only loads when a customer row is opened.
const CustomerLedger = dynamic(() => import("./CustomerLedger"), {
  ssr: false,
});

const ALL_COLUMNS = [
  { key: "name", label: "Name" },
  { key: "phone", label: "Phone" },
  { key: "address", label: "Address" },
  { key: "notes", label: "Notes" },
  { key: "balance", label: "Balance" },
];

const DEFAULT_VISIBLE = new Set([
  "name",
  "phone",
  "address",
  "notes",
  "balance",
]);

const MEASUREMENT_SECTIONS = [
  {
    key: "shirt",
    label: "Shirt",
    fields: [
      { key: "shirt_length", label: "Lambai" },
      { key: "chest", label: "Chest" },
      { key: "waist", label: "Kamar" },
      { key: "shoulder", label: "Shoulder" },
      { key: "sleeve_length", label: "Sleeve" },
      { key: "hip", label: "Hip" },
      { key: "neck", label: "Collar" },
    ],
  },
  {
    key: "pants",
    label: "Pants",
    fields: [
      { key: "outseam", label: "Lambai" },
      { key: "waist", label: "Kamar" },
      { key: "hip", label: "Hip" },
      { key: "bottom", label: "Bottom" },
      { key: "knee", label: "Knee" },
      { key: "thigh", label: "Thigh" },
    ],
  },
];

function createEmptyMeasurements() {
  return {
    unit: "in",
    shirt: Object.fromEntries(
      MEASUREMENT_SECTIONS[0].fields.map(({ key }) => [key, ""]),
    ),
    pants: Object.fromEntries(
      MEASUREMENT_SECTIONS[1].fields.map(({ key }) => [key, ""]),
    ),
  };
}

function normalizeMeasurements(measurements) {
  return {
    unit: "in",
    shirt: Object.fromEntries(
      MEASUREMENT_SECTIONS[0].fields.map(({ key }) => [
        key,
        measurements?.shirt?.[key] == null
          ? ""
          : String(measurements.shirt[key]),
      ]),
    ),
    pants: Object.fromEntries(
      MEASUREMENT_SECTIONS[1].fields.map(({ key }) => [
        key,
        measurements?.pants?.[key] == null
          ? ""
          : String(measurements.pants[key]),
      ]),
    ),
  };
}

function serializeMeasurements(measurements) {
  return Object.fromEntries([
    ["unit", "in"],
    ...MEASUREMENT_SECTIONS.map(({ key, fields }) => [
      key,
      Object.fromEntries(
        fields.flatMap(({ key: fieldKey }) => {
          const value = String(measurements?.[key]?.[fieldKey] ?? "").trim();
          return value ? [[fieldKey, Number(value)]] : [];
        }),
      ),
    ]),
  ]);
}

function getSavedMeasurements(section, values = {}) {
  return section.fields.flatMap(({ key, label }) => {
    const value = values[key];
    return value == null || String(value).trim() === ""
      ? []
      : [{ key, label, value }];
  });
}

function hasMeasurements(measurements) {
  return MEASUREMENT_SECTIONS.some(
    (section) =>
      getSavedMeasurements(section, measurements?.[section.key]).length > 0,
  );
}

function PantsIcon({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 3h12l1 18h-5l-2-9-2 9H5L6 3Z" />
      <path d="M6.2 7h11.6M12 3v5" />
    </svg>
  );
}

const emptyForm = {
  name: "",
  phone: "",
  address: "",
  notes: "",
  measurements: createEmptyMeasurements(),
};

export default function Customers() {
  const toast = useToast();
  const {
    data: customers,
    loading,
    create,
    update,
    remove,
    refetch,
    setData,
  } = useCrud("customers", {
    select: "*",
    orderBy: { column: "created_at", ascending: false },
  });
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [activeList, setActiveList] = useState("customers");
  const [guestCustomers, setGuestCustomers] = useState([]);
  const [guestLoading, setGuestLoading] = useState(true);
  const [guestLoadError, setGuestLoadError] = useState("");
  const [confirmPromote, setConfirmPromote] = useState(null);
  const [promoting, setPromoting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [formData, setFormData] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [ledgerCustomer, setLedgerCustomer] = useState(null);
  const [measurementCustomer, setMeasurementCustomer] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const { visibleCols, setVisibleCols, toggleCol } = useVisibleCols(
    "customers_visible_cols",
    DEFAULT_VISIBLE,
  );

  const guestCustomerIds = customers
    .filter((customer) => !customer.is_permanent)
    .map((customer) => customer.id)
    .join(",");

  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    setGuestLoading(true);

    async function loadGuestCustomers() {
      try {
        const guestSales = await fetchAllRows((from, to) => {
          let query = supabase
            .from("sales")
            .select(
              "id, sale_group_id, customer_id, customer_name, sale_date, remaining_amount",
            );
          query = guestCustomerIds
            ? query.or(
                `customer_id.is.null,customer_id.in.(${guestCustomerIds})`,
              )
            : query.is("customer_id", null);
          return query.order("id", { ascending: true }).range(from, to);
        });
        const guestsByName = new Map();
        const guestsById = new Map();
        const guestRows = [];
        const permanentNames = new Set(
          customers
            .filter((customer) => customer.is_permanent)
            .map((customer) => customer.name.trim().toLowerCase()),
        );

        for (const customer of customers) {
          if (customer.is_permanent) continue;
          const key = customer.name.trim().toLowerCase();
          const guest = {
            id: customer.id,
            name: customer.name,
            saleIds: new Set(),
            lastSaleDate: "",
            balance: 0,
            currentBalance: Number(customer.current_balance) || 0,
            hasSales: false,
          };
          guestsById.set(customer.id, guest);
          guestRows.push(guest);
          if (!guestsByName.has(key)) guestsByName.set(key, guest);
        }

        for (const sale of guestSales) {
          const name = sale.customer_name?.trim() || "";
          const key = name.toLowerCase();
          let guest = sale.customer_id
            ? guestsById.get(sale.customer_id)
            : null;
          if (!guest && !sale.customer_id) {
            if (
              !name ||
              name.toLowerCase() === "walk-in customer" ||
              permanentNames.has(name.toLowerCase())
            ) {
              continue;
            }
            guest = guestsByName.get(key);
            if (!guest) {
              guest = {
                id: null,
                name,
                saleIds: new Set(),
                lastSaleDate: "",
                balance: 0,
                currentBalance: 0,
                hasSales: false,
              };
              guestsByName.set(key, guest);
              guestRows.push(guest);
            }
          }
          if (!guest) continue;
          guest.saleIds.add(sale.sale_group_id || sale.id);
          guest.hasSales = true;
          guest.balance += Number(sale.remaining_amount) || 0;
          if (sale.sale_date > guest.lastSaleDate) {
            guest.lastSaleDate = sale.sale_date;
          }
          if (name) guestsByName.set(key, guest);
        }

        if (!cancelled) {
          setGuestLoadError("");
          setGuestCustomers(
            guestRows
              .map(({ saleIds, hasSales, currentBalance, ...guest }) => ({
                ...guest,
                salesCount: saleIds.size,
                balance: hasSales ? guest.balance : currentBalance,
              }))
              .sort((a, b) => b.lastSaleDate.localeCompare(a.lastSaleDate)),
          );
        }
      } catch (error) {
        console.error("Error loading guest customers:", error);
        if (!cancelled) {
          const message = error?.message || String(error);
          setGuestLoadError(message);
          toast(`Failed to load guest customers: ${message}`, "error");
        }
      } finally {
        if (!cancelled) setGuestLoading(false);
      }
    }

    loadGuestCustomers();
    return () => {
      cancelled = true;
    };
  }, [customers, guestCustomerIds, loading, toast]);

  const col = (key) => visibleCols.has(key);

  const setField = (field, value) =>
    setFormData((prev) => ({ ...prev, [field]: value }));

  function setMeasurement(section, field, value) {
    setFormData((current) => ({
      ...current,
      measurements: {
        ...current.measurements,
        [section]: {
          ...current.measurements[section],
          [field]: value,
        },
      },
    }));
  }

  const permanentCustomers = useMemo(
    () => customers.filter((customer) => customer.is_permanent),
    [customers],
  );

  // Only search in phone if searchTerm looks like a phone number (digits/min length)
  const isPhoneSearch = /^[\d\s\-+]{2,}$/.test(searchTerm.trim());
  const filteredCustomers = useMemo(
    () =>
      permanentCustomers.filter((c) => {
        const nameMatch = c.name
          .toLowerCase()
          .includes(searchTerm.toLowerCase());
        if (isPhoneSearch) {
          const searchDigits = searchTerm.replace(/\D/g, "");
          const phoneDigits = (c.phone || "").replace(/\D/g, "");
          return (
            nameMatch ||
            (searchDigits.length >= 3 && phoneDigits.includes(searchDigits))
          );
        }
        return nameMatch;
      }),
    [permanentCustomers, searchTerm, isPhoneSearch],
  );

  const filteredGuestCustomers = useMemo(
    () =>
      guestCustomers.filter((customer) =>
        customer.name.toLowerCase().includes(searchTerm.toLowerCase()),
      ),
    [guestCustomers, searchTerm],
  );

  const displayedRows =
    activeList === "guests" ? filteredGuestCustomers : filteredCustomers;
  const { page, setPage, paginated, totalPages, total } = usePagedList(
    displayedRows,
    PAGE_SIZE,
    [searchTerm, activeList],
  );

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: formData.name,
        phone: formData.phone,
        address: formData.address,
        notes: formData.notes,
      };
      if (!editingId) payload.is_permanent = true;
      const measurements = serializeMeasurements(formData.measurements);
      const existingCustomer = customers.find(
        (customer) => customer.id === editingId,
      );
      if (
        hasMeasurements(measurements) ||
        (existingCustomer &&
          Object.prototype.hasOwnProperty.call(
            existingCustomer,
            "measurements",
          ))
      ) {
        payload.measurements = measurements;
      }
      if (editingId) {
        await update(editingId, payload);
        toast("Customer updated successfully");
      } else {
        await create(payload);
        toast("Customer added successfully");
      }
      closeForm();
    } catch (error) {
      const errorMessage = [
        error?.message,
        error?.details,
        error?.hint,
      ]
        .filter(Boolean)
        .join(" ");
      const needsMeasurementsMigration =
        ["42703", "PGRST204"].includes(error?.code) &&
        /measurements/i.test(errorMessage);
      console.error("Error saving customer:", {
        code: error?.code,
        message: error?.message || String(error),
        details: error?.details,
        hint: error?.hint,
      });
      toast(
        needsMeasurementsMigration
          ? "Apply the customer measurements migration before saving measurements"
          : "Failed to save customer",
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setFormData(emptyForm);
  }

  async function handleDelete(id) {
    try {
      await remove(id);
      toast("Customer deleted");
    } catch (error) {
      console.error("Error deleting customer:", error);
      toast("Cannot delete customer with associated records", "error");
    } finally {
      setConfirmDelete(null);
    }
  }

  async function handleMakePermanent(customer) {
    setPromoting(true);
    try {
      const { data: promotedCustomerId, error } = await supabase.rpc(
        "promote_guest_customer",
        {
          p_customer_id: customer.id,
          p_customer_name: customer.name,
        },
      );
      if (error) throw error;

      setData((currentCustomers) => {
        const promotedRecord = {
          id: promotedCustomerId,
          name: customer.name,
          phone: customer.phone || "",
          address: customer.address || "",
          credit_limit: 0,
          notes: customer.notes || "",
          is_permanent: true,
          current_balance: customer.balance || 0,
          measurements: customer.measurements || {
            unit: "in",
            shirt: {},
            pants: {},
          },
          created_at: customer.created_at || new Date().toISOString(),
        };
        const alreadyLoaded = currentCustomers.some(
          (item) => item.id === promotedCustomerId,
        );
        return alreadyLoaded
          ? currentCustomers.map((item) =>
              item.id === promotedCustomerId
                ? { ...item, is_permanent: true }
                : item,
            )
          : [promotedRecord, ...currentCustomers];
      });
      await refetch();
      toast(`${customer.name} is now a permanent customer`);
    } catch (error) {
      console.error("Error promoting guest customer:", error);
      toast(
        error?.message || "Failed to make guest customer permanent",
        "error",
      );
    } finally {
      setPromoting(false);
      setConfirmPromote(null);
    }
  }

  function handleWhatsApp(customer) {
    const due = customer.current_balance || 0;
    const msg = `Hello ${customer.name}, your outstanding balance is ₹${formatNumber2(due)}. Please clear at your earliest convenience. Thank you!`;
    const phone = customer.phone?.replace(/\D/g, "");
    const url = phone
      ? `https://wa.me/91${phone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank");
  }

  function handleEdit(customer) {
    setFormData({
      name: customer.name,
      phone: customer.phone,
      address: customer.address,
      notes: customer.notes,
      measurements: normalizeMeasurements(customer.measurements),
    });
    setEditingId(customer.id);
    setShowForm(true);
  }

  if (loading) return <LoadingSpinner className="h-64" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Customers</h1>
          <p className="text-gray-500 mt-1">Manage your customer base</p>
        </div>
        {activeList === "customers" && (
          <div className="flex gap-2">
            <ColumnPicker
              columns={ALL_COLUMNS}
              visibleCols={visibleCols}
              onToggle={toggleCol}
              onReset={() => setVisibleCols(new Set(DEFAULT_VISIBLE))}
            />
            <button
              onClick={() => {
                closeForm();
                setShowForm(true);
              }}
              className="btn btn-primary"
            >
              <Plus className="w-5 h-5 mr-2" />
              Add Customer
            </button>
          </div>
        )}
      </div>

      <div
        className="inline-flex rounded-xl border border-gray-200 bg-gray-50 p-1 dark:border-gray-700 dark:bg-gray-800"
        role="group"
        aria-label="Customer list"
      >
        {[
          {
            id: "customers",
            label: "Customers",
            count: permanentCustomers.length,
          },
          {
            id: "guests",
            label: "Guest Customers",
            count: guestCustomers.length,
          },
        ].map((list) => (
          <button
            key={list.id}
            type="button"
            aria-pressed={activeList === list.id}
            onClick={() => setActiveList(list.id)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              activeList === list.id
                ? "bg-white text-primary-700 shadow-sm dark:bg-gray-700 dark:text-primary-300"
                : "text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
            }`}
          >
            {list.label}
            <span className="ml-2 text-xs opacity-70">{list.count}</span>
          </button>
        ))}
      </div>

      <SearchInput
        value={searchTerm}
        onChange={setSearchTerm}
        placeholder={
          activeList === "guests"
            ? "Search guest customers..."
            : "Search customers..."
        }
      />

      <Modal
        open={showForm}
        onClose={closeForm}
        title={editingId ? "Edit Customer" : "Add Customer"}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField
            field="name"
            label="Name"
            required
            value={formData.name}
            onChange={setField}
            placeholder="Customer name"
          />
          <FormField
            field="phone"
            label="Phone"
            value={formData.phone}
            onChange={setField}
            placeholder="Phone number"
          />
          <FormField
            field="address"
            label="Address"
            value={formData.address}
            onChange={setField}
            placeholder="Address"
          />
          <FormField
            field="notes"
            label="Notes"
            value={formData.notes}
            onChange={setField}
            placeholder="Additional notes"
          >
            <textarea
              value={formData.notes}
              onChange={(e) => setField("notes", e.target.value)}
              className="input"
              rows={3}
              placeholder="Additional notes"
            />
          </FormField>
          <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                  Garment measurements
                </h3>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Fill in the measurements you have.
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-gray-900 px-3 py-1.5 text-[10px] font-bold tracking-wider text-white dark:bg-gray-700">
                INCHES
              </span>
            </div>

            <div className="space-y-3">
              {MEASUREMENT_SECTIONS.map((section) => {
                const isShirt = section.key === "shirt";
                return (
                  <section
                    key={section.key}
                    id={`measurement-${section.key}-panel`}
                    aria-labelledby={`measurement-${section.key}-heading`}
                    className={`rounded-xl border p-4 sm:p-5 ${
                      isShirt
                        ? "border-primary-200 bg-primary-50/60 dark:border-primary-700/60 dark:bg-primary-900/30"
                        : "border-gold-200 bg-[#fcf8ef] dark:border-amber-700/60 dark:bg-amber-950/30"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                            isShirt
                              ? "bg-primary-100 text-primary-700 dark:bg-primary-900/60 dark:text-green-300"
                              : "bg-gold-100 text-gold-700 dark:bg-amber-900/40 dark:text-amber-300"
                          }`}
                        >
                          {isShirt ? (
                            <Shirt className="h-5 w-5" aria-hidden="true" />
                          ) : (
                            <PantsIcon className="h-5 w-5" />
                          )}
                        </div>
                        <div>
                          <p
                            className={`text-[10px] font-bold uppercase tracking-[0.16em] ${
                              isShirt
                                ? "text-primary-700 dark:text-green-300"
                                : "text-gold-700 dark:text-amber-300"
                            }`}
                          >
                            {isShirt ? "Upper body" : "Lower body"}
                          </p>
                          <h4
                            id={`measurement-${section.key}-heading`}
                            className="mt-1 text-base font-bold text-gray-900 dark:text-gray-100"
                          >
                            {section.label} measurements
                          </h4>
                        </div>
                      </div>
                      <span className="rounded-full border border-white/80 bg-white px-2.5 py-1 text-[10px] font-semibold text-gray-500 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200">
                        {section.fields.length} measurements
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
                      {section.fields.map(({ key, label }) => (
                        <label
                          key={key}
                          htmlFor={`measurement-${section.key}-${key}`}
                          className="block text-xs font-semibold text-gray-700 dark:text-gray-300"
                        >
                          {label}
                          <span className="relative mt-1 block">
                            <input
                              id={`measurement-${section.key}-${key}`}
                              type="number"
                              min="0.25"
                              step="0.25"
                              value={
                                formData.measurements[section.key]?.[key] ?? ""
                              }
                              onChange={(event) =>
                                setMeasurement(
                                  section.key,
                                  key,
                                  event.target.value,
                                )
                              }
                              className="input bg-white pr-9 text-sm dark:bg-gray-800 dark:text-gray-100 dark:placeholder:text-gray-500"
                              placeholder="—"
                            />
                            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-gray-400 dark:text-gray-400">
                              in
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          </section>
          <FormActions
            onCancel={closeForm}
            isSubmitting={saving}
            submitLabel={editingId ? "Update Customer" : "Add Customer"}
          />
        </form>
      </Modal>

      <Modal
        open={Boolean(measurementCustomer)}
        onClose={() => setMeasurementCustomer(null)}
        title={
          measurementCustomer
            ? `${measurementCustomer.name} measurements`
            : "Customer measurements"
        }
        size="lg"
      >
        {measurementCustomer && (
          <div className="space-y-5">
            {hasMeasurements(measurementCustomer.measurements) ? (
              MEASUREMENT_SECTIONS.map((section) => {
                const saved = getSavedMeasurements(
                  section,
                  measurementCustomer.measurements?.[section.key],
                );
                if (saved.length === 0) return null;

                const isShirt = section.key === "shirt";
                return (
                  <section
                    key={section.key}
                    className={`rounded-xl border p-4 sm:p-5 ${
                      isShirt
                        ? "border-primary-200 bg-primary-50/60 dark:border-primary-700/60 dark:bg-primary-900/30"
                        : "border-gold-200 bg-[#fcf8ef] dark:border-amber-700/60 dark:bg-amber-950/30"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                            isShirt
                              ? "bg-primary-100 text-primary-700 dark:bg-primary-900/60 dark:text-green-300"
                              : "bg-gold-100 text-gold-700 dark:bg-amber-900/40 dark:text-amber-300"
                          }`}
                        >
                          {isShirt ? (
                            <Shirt className="h-5 w-5" aria-hidden="true" />
                          ) : (
                            <PantsIcon className="h-5 w-5" />
                          )}
                        </div>
                        <div>
                          <p
                            className={`text-[10px] font-bold uppercase tracking-[0.16em] ${
                              isShirt
                                ? "text-primary-700 dark:text-green-300"
                                : "text-gold-700 dark:text-amber-300"
                            }`}
                          >
                            {isShirt ? "Upper body" : "Lower body"}
                          </p>
                          <h3 className="mt-1 text-base font-bold text-gray-900 dark:text-gray-100">
                            {section.label} measurements
                          </h3>
                        </div>
                      </div>
                      <span className="rounded-full border border-white/80 bg-white px-2.5 py-1 text-[10px] font-semibold text-gray-500 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200">
                        {saved.length} saved
                      </span>
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {saved.map(({ key, label, value }) => (
                        <div
                          key={key}
                          className="rounded-lg border border-white/80 bg-white/90 px-3 py-2.5 dark:border-gray-700 dark:bg-gray-800"
                        >
                          <dt className="text-xs text-gray-500 dark:text-gray-400">
                            {label}
                          </dt>
                          <dd className="mt-1 text-base font-bold text-gray-900 dark:text-gray-100">
                            {Number(value).toLocaleString("en-IN", {
                              maximumFractionDigits: 2,
                            })}{" "}
                            in
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                );
              })
            ) : (
              <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-500">
                No measurements saved for this customer yet.
              </p>
            )}
            <div className="flex justify-end border-t border-gray-100 pt-4">
              <button
                type="button"
                onClick={() => {
                  handleEdit(measurementCustomer);
                  setMeasurementCustomer(null);
                }}
                className="btn btn-primary"
              >
                {hasMeasurements(measurementCustomer.measurements)
                  ? "Edit measurements"
                  : "Add measurements"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {activeList === "guests" ? (
        guestLoading ? (
          <LoadingSpinner className="h-64" />
        ) : guestLoadError ? (
          <div
            role="alert"
            className="rounded-xl border border-error-200 bg-error-50 p-4 text-sm text-error-700"
          >
            Guest customers could not be loaded.
          </div>
        ) : total === 0 ? (
          <EmptyState
            icon={Users}
            title="No guest customers yet"
            searchTerm={searchTerm}
            description={
              searchTerm
                ? "Try a different search term"
                : "Existing customers and names entered during sales appear here until made permanent"
            }
          />
        ) : (
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50">
                    <th className="px-4 py-3 text-left font-semibold text-gray-600">
                      Guest customer
                    </th>
                    <th className="px-4 py-3 text-right font-semibold text-gray-600">
                      Sales
                    </th>
                    <th className="px-4 py-3 text-right font-semibold text-gray-600">
                      Balance
                    </th>
                    <th className="px-4 py-3 text-right font-semibold text-gray-600">
                              Last sale
                    </th>
                            <th className="px-4 py-3 text-right font-semibold text-gray-600">
                              Actions
                            </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {paginated.map((customer) => (
                    <tr
                      key={customer.name.toLowerCase()}
                      className="hover:bg-gray-50 transition-colors"
                    >
                      <td className="px-4 py-3 font-medium text-gray-900">
                        {customer.name}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-600">
                        {customer.salesCount}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={`font-semibold ${
                            customer.balance > 0
                              ? "text-warning-600"
                              : "text-accent-600"
                          }`}
                        >
                          {customer.balance > 0
                            ? `₹${formatNumber2(customer.balance)}`
                            : "Cleared ✓"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-gray-600">
                        {customer.lastSaleDate
                          ? formatDateShort(customer.lastSaleDate)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setConfirmPromote(customer)}
                          disabled={promoting}
                          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-primary-700 hover:bg-primary-50 disabled:opacity-50 dark:text-primary-300 dark:hover:bg-primary-900/30"
                        >
                          <UserCheck className="h-4 w-4" />
                          Make Permanent
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        <>
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50">
                {col("name") && (
                  <th className="text-left px-4 py-3 font-semibold text-gray-600">
                    Name
                  </th>
                )}
                {col("phone") && (
                  <th className="text-left px-4 py-3 font-semibold text-gray-600">
                    Phone
                  </th>
                )}
                {col("address") && (
                  <th className="text-left px-4 py-3 font-semibold text-gray-600">
                    Address
                  </th>
                )}
                {col("notes") && (
                  <th className="text-left px-4 py-3 font-semibold text-gray-600">
                    Notes
                  </th>
                )}
                {col("balance") && (
                  <th className="text-right px-4 py-3 font-semibold text-gray-600">
                    Balance
                  </th>
                )}
                <th className="text-right px-4 py-3 font-semibold text-gray-600">
                  Actions
                </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {paginated.map((customer) => (
                <tr
                  key={customer.id}
                  className="hover:bg-gray-50 transition-colors"
                >
                  {col("name") && (
                    <td className="px-4 py-3">
                      <span className="font-medium text-gray-900">
                        {customer.name}
                      </span>
                    </td>
                  )}
                  {col("phone") && (
                    <td className="px-4 py-3">
                      {customer.phone ? (
                        <span className="flex items-center gap-1.5 text-gray-600">
                          <Phone className="w-3.5 h-3.5 text-gray-400" />
                          {customer.phone}
                        </span>
                      ) : (
                        <span className="text-gray-300">—</span>
                      )}
                    </td>
                  )}
                  {col("address") && (
                    <td className="px-4 py-3">
                      {customer.address ? (
                        <span className="flex items-center gap-1.5 text-gray-600">
                          <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span className="truncate max-w-[180px] block">
                            {customer.address}
                          </span>
                        </span>
                      ) : (
                        <span className="text-gray-300">—</span>
                      )}
                    </td>
                  )}
                  {col("notes") && (
                    <td className="px-4 py-3">
                      {customer.notes ? (
                        <span className="text-gray-500 italic text-xs">
                          {customer.notes}
                        </span>
                      ) : (
                        <span className="text-gray-300">—</span>
                      )}
                    </td>
                  )}
                  {col("balance") && (
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`font-semibold ${
                          customer.current_balance > 0
                            ? "text-warning-600"
                            : "text-accent-600"
                        }`}
                      >
                        {customer.current_balance > 0
                          ? `₹${formatNumber2(Number(customer.current_balance))}`
                          : "Cleared ✓"}
                      </span>
                    </td>
                  )}
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => setMeasurementCustomer(customer)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-gray-500 hover:bg-primary-50 hover:text-primary-600"
                        title="View measurements"
                        aria-label={`View measurements for ${customer.name}`}
                      >
                        <Ruler className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setLedgerCustomer(customer)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-gray-500 hover:bg-primary-50 hover:text-primary-600"
                        title="View Ledger"
                        aria-label={`View ledger for ${customer.name}`}
                      >
                        <BookOpen className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleEdit(customer)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                        aria-label={`Edit ${customer.name}`}
                        title={`Edit ${customer.name}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      {customer.current_balance > 0 && (
                        <button
                          onClick={() => handleWhatsApp(customer)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-gray-500 hover:bg-green-50 hover:text-green-600"
                          title="Send WhatsApp reminder"
                          aria-label={`Send payment reminder to ${customer.name}`}
                        >
                          <MessageCircle className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={() => setConfirmDelete(customer.id)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600"
                        aria-label={`Delete ${customer.name}`}
                        title={`Delete ${customer.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {total === 0 && (
            <EmptyState
              icon={Users}
              title="No permanent customers yet"
              searchTerm={searchTerm}
              description={
                searchTerm
                  ? "Try a different search term"
                  : "Click Add Customer to get started"
              }
            />
          )}
        </>
      )}

      {total > 0 &&
        (activeList === "customers" || (!guestLoading && !guestLoadError)) && (
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          onPageChange={setPage}
          totalItems={total}
          label={activeList === "guests" ? "guest customers" : "customers"}
        />
        )}

      {ledgerCustomer && (
        <CustomerLedger
          customer={ledgerCustomer}
          onClose={() => setLedgerCustomer(null)}
        />
      )}

      {confirmDelete && (
        <ConfirmModal
          message="This permanently deletes the customer record. Existing sales will remain, but they will no longer be linked to this customer."
          onConfirm={() => handleDelete(confirmDelete)}
          onCancel={() => setConfirmDelete(null)}
        />
      )}

      {confirmPromote && (
        <ConfirmModal
          message={`Make ${confirmPromote.name} permanent and link their existing guest sales to the permanent customer record?`}
          confirmLabel="Make Permanent"
          danger={false}
          onConfirm={() => handleMakePermanent(confirmPromote)}
          onCancel={() => setConfirmPromote(null)}
        />
      )}

    </div>
  );
}
