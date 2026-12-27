"use client";
import { useState, useMemo } from "react";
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
import { formatNumber2 } from "../utils/formatters";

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
  } = useCrud("customers", {
    select: "*",
    orderBy: { column: "created_at", ascending: false },
  });
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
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

  // Only search in phone if searchTerm looks like a phone number (digits/min length)
  const isPhoneSearch = /^[\d\s\-+]{2,}$/.test(searchTerm.trim());
  const filteredCustomers = useMemo(
    () =>
      customers.filter((c) => {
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
    [customers, searchTerm, isPhoneSearch],
  );

  const { page, setPage, paginated, totalPages, total } = usePagedList(
    filteredCustomers,
    PAGE_SIZE,
    [searchTerm],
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
      </div>

      <SearchInput
        value={searchTerm}
        onChange={setSearchTerm}
        placeholder="Search customers..."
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

      <Pagination
        currentPage={page}
        totalPages={totalPages}
        onPageChange={setPage}
        totalItems={total}
        label="customers"
      />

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

      {total === 0 && (
        <EmptyState
          icon={Users}
          title="No customers added yet"
          searchTerm={searchTerm}
          description={
            searchTerm
              ? "Try a different search term"
              : "Click Add Customer to get started"
          }
        />
      )}
    </div>
  );
}
