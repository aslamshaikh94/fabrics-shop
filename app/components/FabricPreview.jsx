"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Camera, ImagePlus, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

const DEFAULT_STYLE = {
  collar: "classic",
  cuffs: "single",
  front: "standard",
  back: "plain",
  pocket: "patch",
  fit: "regular",
};

const OPTIONS = {
  collar: [
    { value: "classic",    label: "Classic",      desc: "Pointed tips" },
    { value: "spread",     label: "Spread",       desc: "Wide angle" },
    { value: "banded",     label: "Band",         desc: "No leaf" },
    { value: "buttondown", label: "Button-down",  desc: "Tips buttoned" },
    { value: "cutaway",    label: "Cutaway",      desc: "Very wide" },
    { value: "wingtip",    label: "Wing-tip",     desc: "Formal fold" },
  ],
  cuffs: [
    { value: "single", label: "Single",  desc: "1 button" },
    { value: "double", label: "Double",  desc: "2 buttons" },
    { value: "french", label: "French",  desc: "Cufflinks" },
    { value: "barrel", label: "Barrel",  desc: "Rounded" },
  ],
  front: [
    { value: "standard", label: "Standard", desc: "Classic placket" },
    { value: "hidden",   label: "Hidden",   desc: "Concealed" },
    { value: "french",   label: "French",   desc: "Fly front" },
  ],
  back: [
    { value: "plain",       label: "Plain",        desc: "No pleat" },
    { value: "centerpleat", label: "Center pleat", desc: "Single pleat" },
    { value: "boxpleat",    label: "Box pleat",    desc: "Wide pleat" },
    { value: "sidepleat",   label: "Side pleats",  desc: "Two pleats" },
  ],
  pocket: [
    { value: "patch", label: "Patch", desc: "Sewn on" },
    { value: "flap",  label: "Flap",  desc: "With flap" },
    { value: "none",  label: "None",  desc: "No pocket" },
  ],
  fit: [
    { value: "slim",    label: "Slim",    desc: "Fitted" },
    { value: "regular", label: "Regular", desc: "Classic" },
    { value: "relaxed", label: "Relaxed", desc: "Loose" },
  ],
};

// ── Collar mini-diagrams ──────────────────────────────────────────────────────
function CollarIcon({ type, selected }) {
  const s = selected ? "#1c5b34" : "#9ca3af";
  const f = selected ? "#dcfce7" : "#f9fafb";
  if (type === "classic") return (
    <svg viewBox="0 0 56 36" className="h-7 w-full" aria-hidden="true">
      <path d="M16 8Q28 15 40 8L36 22Q28 27 20 22Z" fill={f} stroke={s} strokeWidth="1.4" strokeLinejoin="round"/>
      <path d="M20 22Q28 19 36 22L32 33Q28 35 24 33Z" fill="#fff" stroke={s} strokeWidth="1.2" strokeLinejoin="round"/>
      <path d="M16 8L11 20Q15 26 20 22" fill="#fff" stroke={s} strokeWidth="1.2" strokeLinejoin="round"/>
      <path d="M40 8L45 20Q41 26 36 22" fill="#fff" stroke={s} strokeWidth="1.2" strokeLinejoin="round"/>
    </svg>
  );
  if (type === "spread") return (
    <svg viewBox="0 0 56 36" className="h-7 w-full" aria-hidden="true">
      <path d="M16 8Q28 15 40 8L36 22Q28 27 20 22Z" fill={f} stroke={s} strokeWidth="1.4" strokeLinejoin="round"/>
      <path d="M20 22Q28 19 36 22L28 34Z" fill="#fff" stroke={s} strokeWidth="1.2" strokeLinejoin="round"/>
      <path d="M16 8L7 18Q12 26 20 22" fill="#fff" stroke={s} strokeWidth="1.2" strokeLinejoin="round"/>
      <path d="M40 8L49 18Q44 26 36 22" fill="#fff" stroke={s} strokeWidth="1.2" strokeLinejoin="round"/>
    </svg>
  );
  if (type === "banded") return (
    <svg viewBox="0 0 56 36" className="h-7 w-full" aria-hidden="true">
      <path d="M16 10Q28 17 40 10L38 24Q28 30 18 24Z" fill="#fff" stroke={s} strokeWidth="1.4" strokeLinejoin="round"/>
      <circle cx="28" cy="27" r="2" fill={s}/>
    </svg>
  );
  if (type === "buttondown") return (
    <svg viewBox="0 0 56 36" className="h-7 w-full" aria-hidden="true">
      <path d="M16 8Q28 15 40 8L36 22Q28 27 20 22Z" fill={f} stroke={s} strokeWidth="1.4" strokeLinejoin="round"/>
      <path d="M20 22Q28 19 36 22L32 33Q28 35 24 33Z" fill="#fff" stroke={s} strokeWidth="1.2" strokeLinejoin="round"/>
      <path d="M16 8L11 20Q15 26 20 22" fill="#fff" stroke={s} strokeWidth="1.2" strokeLinejoin="round"/>
      <path d="M40 8L45 20Q41 26 36 22" fill="#fff" stroke={s} strokeWidth="1.2" strokeLinejoin="round"/>
      <circle cx="18" cy="27" r="1.6" fill="none" stroke={s} strokeWidth="1"/>
      <circle cx="38" cy="27" r="1.6" fill="none" stroke={s} strokeWidth="1"/>
    </svg>
  );
  if (type === "cutaway") return (
    <svg viewBox="0 0 56 36" className="h-7 w-full" aria-hidden="true">
      <path d="M16 8Q28 15 40 8L36 22Q28 27 20 22Z" fill={f} stroke={s} strokeWidth="1.4" strokeLinejoin="round"/>
      <path d="M20 22Q28 19 36 22L28 33Z" fill="#fff" stroke={s} strokeWidth="1.2" strokeLinejoin="round"/>
      <path d="M16 8L5 16Q9 26 20 22" fill="#fff" stroke={s} strokeWidth="1.2" strokeLinejoin="round"/>
      <path d="M40 8L51 16Q47 26 36 22" fill="#fff" stroke={s} strokeWidth="1.2" strokeLinejoin="round"/>
    </svg>
  );
  if (type === "wingtip") return (
    <svg viewBox="0 0 56 36" className="h-7 w-full" aria-hidden="true">
      <path d="M16 10Q28 17 40 10L38 22Q28 28 18 22Z" fill={f} stroke={s} strokeWidth="1.4" strokeLinejoin="round"/>
      <path d="M18 22L14 18L18 13" fill="#fff" stroke={s} strokeWidth="1.2" strokeLinejoin="round"/>
      <path d="M38 22L42 18L38 13" fill="#fff" stroke={s} strokeWidth="1.2" strokeLinejoin="round"/>
    </svg>
  );
  return null;
}

// ── Option picker row ─────────────────────────────────────────────────────────
function OptionPicker({ label, optionKey, options, value, onChange, showIcon }) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => {
          const selected = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange(optionKey, opt.value)}
              className={`flex flex-col items-center rounded-xl border px-3 py-2 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
                selected
                  ? "border-primary-500 bg-primary-50 text-primary-800"
                  : "border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:bg-gray-50"
              }`}
              style={{ minWidth: showIcon ? 72 : 64 }}
            >
              {showIcon && <CollarIcon type={opt.value} selected={selected} />}
              <span className="mt-0.5 text-[11px] font-semibold leading-tight">{opt.label}</span>
              <span className="text-[9px] leading-tight opacity-60">{opt.desc}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Photo picker ──────────────────────────────────────────────────────────────
function PhotoPicker({ id, capture, onChange }) {
  return (
    <div className="flex flex-wrap gap-2">
      <label htmlFor={`${id}-camera`} className="btn btn-primary cursor-pointer px-3 py-2 text-sm">
        <Camera className="mr-1.5 h-4 w-4" /> Take photo
      </label>
      <input id={`${id}-camera`} type="file" accept="image/*" capture={capture} onChange={onChange} className="sr-only" />
      <label htmlFor={`${id}-file`} className="btn btn-secondary cursor-pointer px-3 py-2 text-sm">
        <ImagePlus className="mr-1.5 h-4 w-4" /> Choose photo
      </label>
      <input id={`${id}-file`} type="file" accept="image/*" onChange={onChange} className="sr-only" />
    </div>
  );
}

function getOptionLabel(group, value) {
  return OPTIONS[group].find((option) => option.value === value)?.label ?? value;
}

function ShirtMockup({ fabricPhoto, textureScale, style, view }) {
  const fabricZoom = textureScale / 100;
  const fabricImageWidth = 330 * fabricZoom;
  const fabricImageHeight = 360 * fabricZoom;
  const patternId = `fabric-texture-${view}`;
  const fabricFill = fabricPhoto ? `url(#${patternId})` : "#f8fafc";
  const fitScale =
    style.fit === "slim" ? 0.93 : style.fit === "relaxed" ? 1.06 : 1;

  return (
    <div
      className="relative mx-auto aspect-[11/12] w-full max-w-[330px] overflow-hidden rounded-lg bg-white"
      role="img"
      aria-label={`${view} shirt preview, ${getOptionLabel("collar", style.collar)} collar, ${getOptionLabel("fit", style.fit)} fit${fabricPhoto ? " with selected fabric" : ""}`}
    >
      <div
        className="absolute inset-0"
        style={{
          transform: `scaleX(${fitScale})`,
          transformOrigin: "center",
        }}
      >
        <div
          className="absolute inset-0 bg-center bg-no-repeat"
          style={{
            backgroundImage: `url('/shirt-template-${view}.png')`,
            backgroundSize: "100% 100%",
          }}
        />
        {fabricPhoto && (
          <div
            className="pointer-events-none absolute inset-0 overflow-hidden"
            aria-hidden="true"
            style={{
              maskImage: `url('/shirt-template-${view}-mask.png')`,
              maskMode: "alpha",
              maskRepeat: "no-repeat",
              maskSize: "100% 100%",
              WebkitMaskImage: `url('/shirt-template-${view}-mask.png')`,
              WebkitMaskRepeat: "no-repeat",
              WebkitMaskSize: "100% 100%",
              opacity: 0.72,
              mixBlendMode: "multiply",
            }}
          >
            <div
              className="absolute inset-0"
              style={{
                backgroundImage: `url("${fabricPhoto.url}")`,
                backgroundRepeat: "no-repeat",
                backgroundPosition: "center",
                backgroundSize: "cover",
                transform: `scale(${fabricZoom})`,
                transformOrigin: "center",
              }}
            />
          </div>
        )}
        <svg
          viewBox="0 0 330 360"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            {fabricPhoto && (
              <pattern
                id={patternId}
                patternUnits="userSpaceOnUse"
                x={(330 - fabricImageWidth) / 2}
                y={(360 - fabricImageHeight) / 2}
                width={fabricImageWidth}
                height={fabricImageHeight}
              >
                <image
                  href={fabricPhoto.url}
                  width={fabricImageWidth}
                  height={fabricImageHeight}
                  preserveAspectRatio="xMidYMid slice"
                />
              </pattern>
            )}
          </defs>

          {view === "front" ? (
            <>
              {style.collar === "buttondown" && (
                <>
                  <circle cx="145" cy="53" r="2" fill="#8b8173" />
                  <circle cx="215" cy="53" r="2" fill="#8b8173" />
                </>
              )}
              {style.front === "hidden" && (
                <path
                  d="M174 63h12v251h-12z"
                  fill={fabricFill}
                  opacity="0.55"
                  style={fabricPhoto ? { mixBlendMode: "multiply" } : undefined}
                />
              )}
              {style.front === "french" && (
                <path
                  d="M172 66v240m16-240v240"
                  fill="none"
                  stroke="#69747e"
                  strokeOpacity="0.45"
                  strokeWidth="0.8"
                />
              )}
              {style.pocket !== "none" && (
                <>
                  <path
                    d="M202 102h27v40q-13 10-27 0z"
                    fill="none"
                    stroke="#69747e"
                    strokeOpacity="0.48"
                    strokeWidth="0.8"
                  />
                  {style.pocket === "flap" && (
                    <path
                      d="m202 103 13 7 14-7v11h-27z"
                      fill="none"
                      stroke="#69747e"
                      strokeOpacity="0.48"
                      strokeWidth="0.8"
                    />
                  )}
                </>
              )}
            </>
          ) : (
            <>
              {style.back === "centerpleat" && (
                <path
                  d="M178 63v113m-4-112v111"
                  fill="none"
                  stroke="#69747e"
                  strokeOpacity="0.28"
                  strokeWidth="1"
                />
              )}
              {style.back === "boxpleat" && (
                <path
                  d="M169 64v60m18-60v60m-18-48h18"
                  fill="none"
                  stroke="#69747e"
                  strokeOpacity="0.28"
                  strokeWidth="1"
                />
              )}
              {style.back === "sidepleat" && (
                <path
                  d="M143 66v100m44-100v100"
                  fill="none"
                  stroke="#69747e"
                  strokeOpacity="0.28"
                  strokeWidth="1"
                />
              )}
            </>
          )}

          {style.cuffs === "french" && (
            <path
              d="m43 294 27 4m190-4 27-4"
              fill="none"
              stroke="#69747e"
              strokeOpacity="0.55"
              strokeWidth="1"
            />
          )}
          {style.cuffs === "double" && (
            <path
              d="m43 298 27 4m190-4 27-4"
              fill="none"
              stroke="#69747e"
              strokeOpacity="0.4"
              strokeWidth="0.8"
            />
          )}
        </svg>
      </div>
    </div>
  );
}

export default function FabricPreview() {
  const [fabricPhoto, setFabricPhoto] = useState(null);
  const [customerPhoto, setCustomerPhoto] = useState(null);
  const [photoErrors, setPhotoErrors] = useState({});
  const [textureScale, setTextureScale] = useState(100);
  const [style, setStyle] = useState({ ...DEFAULT_STYLE });
  const [view, setView] = useState("front");
  const objectUrls = useRef({ fabric: null, customer: null });

  useEffect(
    () => () => {
      Object.values(objectUrls.current).forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
    },
    [],
  );

  function handlePhotoChange(event, kind) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setPhotoErrors((current) => ({
        ...current,
        [kind]: "Choose an image file.",
      }));
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setPhotoErrors((current) => ({
        ...current,
        [kind]: "Choose an image smaller than 10 MB.",
      }));
      return;
    }

    const url = URL.createObjectURL(file);
    const previousUrl = objectUrls.current[kind];
    if (previousUrl) URL.revokeObjectURL(previousUrl);
    objectUrls.current[kind] = url;

    const photo = { url, name: file.name };
    if (kind === "fabric") setFabricPhoto(photo);
    else setCustomerPhoto(photo);
    setPhotoErrors((current) => ({ ...current, [kind]: "" }));
  }

  function clearPhoto(kind) {
    const previousUrl = objectUrls.current[kind];
    if (previousUrl) URL.revokeObjectURL(previousUrl);
    objectUrls.current[kind] = null;

    if (kind === "fabric") setFabricPhoto(null);
    else setCustomerPhoto(null);
    setPhotoErrors((current) => ({ ...current, [kind]: "" }));
  }

  function updateStyle(optionKey, value) {
    setStyle((current) => ({ ...current, [optionKey]: value }));
    if (optionKey === "back") setView("back");
    if (["collar", "front", "pocket", "fit"].includes(optionKey))
      setView("front");
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-primary-700">
            Customer preview
          </p>
          <h1 className="text-2xl font-bold text-gray-900">Fabric Preview</h1>
          <p className="mt-1 max-w-2xl text-sm text-gray-500">
            Preview your fabric on a photo-based shirt template and compare
            collar and shirt details.
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-accent-50 px-3 py-1.5 text-xs font-medium text-accent-800">
          <ShieldCheck className="h-4 w-4" />
          Photos stay on this device
        </span>
      </header>

      <div className="grid gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
        <section className="card h-fit space-y-5 p-4">
          <div>
            <h2 className="mb-3 text-sm font-semibold text-gray-800">
              1. Fabric sample
            </h2>
            <PhotoPicker
              id="fabric-sample"
              capture="environment"
              onChange={(event) => handlePhotoChange(event, "fabric")}
            />
            {photoErrors.fabric && (
              <p className="mt-2 text-xs text-red-600">{photoErrors.fabric}</p>
            )}
            {fabricPhoto && (
              <div className="mt-3 flex items-center gap-3 rounded-lg bg-gray-50 p-2">
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md">
                  <Image
                    src={fabricPhoto.url}
                    alt="Selected fabric sample"
                    fill
                    unoptimized
                    className="object-cover"
                  />
                </div>
                <p className="min-w-0 flex-1 truncate text-xs text-gray-600">
                  {fabricPhoto.name}
                </p>
                <button
                  type="button"
                  onClick={() => clearPhoto("fabric")}
                  className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600"
                  aria-label="Remove fabric photo"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <div className="border-t border-gray-100 pt-4">
            <h2 className="mb-3 text-sm font-semibold text-gray-800">
              2. Customer photo <span className="font-normal text-gray-400">(optional)</span>
            </h2>
            <PhotoPicker
              id="customer-photo"
              capture="user"
              onChange={(event) => handlePhotoChange(event, "customer")}
            />
            {photoErrors.customer && (
              <p className="mt-2 text-xs text-red-600">
                {photoErrors.customer}
              </p>
            )}
            {customerPhoto && (
              <div className="mt-3 flex items-center gap-3 rounded-lg bg-gray-50 p-2">
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md">
                  <Image
                    src={customerPhoto.url}
                    alt="Selected customer photo"
                    fill
                    unoptimized
                    className="object-cover"
                  />
                </div>
                <p className="min-w-0 flex-1 truncate text-xs text-gray-600">
                  {customerPhoto.name}
                </p>
                <button
                  type="button"
                  onClick={() => clearPhoto("customer")}
                  className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600"
                  aria-label="Remove customer photo"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )}
            <p className="mt-2 text-xs leading-relaxed text-gray-400">
              The customer photo is shown beside the shirt; it is not altered
              or uploaded.
            </p>
          </div>

          <div className="border-t border-gray-100 pt-4">
            <label
              htmlFor="texture-scale"
              className="flex items-center justify-between text-xs font-medium text-gray-600"
            >
              Fabric photo zoom
              <span className="tabular-nums text-gray-400">
                {textureScale}%
              </span>
            </label>
            <input
              id="texture-scale"
              type="range"
              min="100"
              max="180"
              step="10"
              value={textureScale}
              onChange={(event) => setTextureScale(Number(event.target.value))}
              className="mt-2 w-full accent-gold-500"
            />
          </div>

          {(fabricPhoto || customerPhoto) && (
            <button
              type="button"
              onClick={() => {
                clearPhoto("fabric");
                clearPhoto("customer");
                setTextureScale(100);
              }}
              className="btn btn-secondary w-full text-sm"
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              Clear photos
            </button>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-gray-800">Preview</h2>
              <p className="mt-0.5 text-xs text-gray-400">
                Photo-based preview; collar shape is shown in its selected sketch.
              </p>
            </div>
          </div>

          <div className="space-y-5 border-b border-gray-100 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-gray-800">
                Style your shirt
              </h3>
              <button
                type="button"
                onClick={() => {
                  setStyle({ ...DEFAULT_STYLE });
                  setView("front");
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary-700 hover:text-primary-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset styles
              </button>
            </div>

            <div className="grid gap-5 2xl:grid-cols-2">
              <OptionPicker
                label="Collar — default: Classic"
                optionKey="collar"
                options={OPTIONS.collar}
                value={style.collar}
                onChange={updateStyle}
                showIcon
              />
              <OptionPicker
                label="Cuffs"
                optionKey="cuffs"
                options={OPTIONS.cuffs}
                value={style.cuffs}
                onChange={updateStyle}
              />
              <OptionPicker
                label="Front"
                optionKey="front"
                options={OPTIONS.front}
                value={style.front}
                onChange={updateStyle}
              />
              <OptionPicker
                label="Back"
                optionKey="back"
                options={OPTIONS.back}
                value={style.back}
                onChange={updateStyle}
              />
              <OptionPicker
                label="Pocket"
                optionKey="pocket"
                options={OPTIONS.pocket}
                value={style.pocket}
                onChange={updateStyle}
              />
              <OptionPicker
                label="Fit"
                optionKey="fit"
                options={OPTIONS.fit}
                value={style.fit}
                onChange={updateStyle}
              />
            </div>
          </div>

          <div className="grid gap-4 p-4 md:grid-cols-2">
            <div className="rounded-xl bg-[#f7f8f2] p-3 dark:bg-gray-900">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-gray-600">
                  Shirt template
                </p>
                <div
                  className="inline-flex rounded-lg bg-white/80 p-0.5 dark:bg-gray-800"
                  role="group"
                  aria-label="Shirt preview side"
                >
                  {["front", "back"].map((side) => (
                    <button
                      key={side}
                      type="button"
                      aria-pressed={view === side}
                      onClick={() => setView(side)}
                      className={`rounded-md px-2.5 py-1 text-[10px] font-medium capitalize transition ${
                        view === side
                          ? "bg-primary-600 text-white"
                          : "text-gray-500 hover:text-gray-800 dark:text-gray-300"
                      }`}
                    >
                      {side}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mb-1 text-[10px] text-gray-500">
                {fabricPhoto ? "Fabric applied" : "Add a fabric photo"}
              </p>
              <ShirtMockup
                fabricPhoto={fabricPhoto}
                textureScale={textureScale}
                style={style}
                view={view}
              />
            </div>

            <div className="rounded-xl bg-[#f7f8f2] p-3 dark:bg-gray-900">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold text-gray-600">
                  Customer photo
                </p>
                {customerPhoto && (
                  <span className="rounded-full bg-white/80 px-2 py-1 text-[10px] font-medium text-gray-500 dark:bg-gray-800">
                    Original photo
                  </span>
                )}
              </div>
              {customerPhoto ? (
                <div className="relative mx-auto aspect-[4/5] max-h-[400px] overflow-hidden rounded-lg bg-white dark:bg-gray-800">
                  <Image
                    src={customerPhoto.url}
                    alt="Customer photo shown beside the shirt preview"
                    fill
                    unoptimized
                    className="object-contain"
                  />
                </div>
              ) : (
                <div className="flex aspect-[4/5] max-h-[400px] flex-col items-center justify-center rounded-lg border border-dashed border-gold-200 bg-white/60 px-5 text-center dark:bg-gray-800">
                  <Camera className="mb-3 h-8 w-8 text-gold-600" />
                  <p className="text-sm font-medium text-gray-700">
                    Add a customer photo
                  </p>
                  <p className="mt-1 text-xs text-gray-400">
                    It will appear beside the shirt preview.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
