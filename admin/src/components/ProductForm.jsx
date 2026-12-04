import React, { useState } from "react";
import { toast } from "react-toastify";
import { Link } from "react-router-dom";
import { currency } from "../App";
import { CloseIcon, ImageIcon } from "./Icons";

const SIZE_OPTIONS = ["S", "M", "L", "XL", "XXL"];

const DETAIL_FIELDS = [
  ["material", "Material", "e.g. 100% cotton"],
  ["color", "Colour", "e.g. Navy blue"],
  ["fit", "Fit", "e.g. Regular fit"],
  ["occasion", "Occasion", "e.g. Casual"],
];

const EMPTY = {
  name: "",
  description: "",
  price: "",
  category: "Men",
  subCategory: "Topwear",
  bestSeller: false,
  material: "",
  color: "",
  fit: "",
  occasion: "",
  care: "",
};

// Four image slots. Each holds an image the product already has ({ url }),
// a newly chosen file ({ file, preview }), or nothing (null).
const slotsFrom = (images = []) => [0, 1, 2, 3].map((index) => (images[index] ? { url: images[index] } : null));

// Builds the multipart form the API expects for /api/product/add and /update
const toFormData = (values, stock, slots) => {
  const formData = new FormData();
  Object.entries(values).forEach(([key, value]) => formData.append(key, value));

  // Sizes in the usual order, with their stock
  const sizes = Object.keys(stock)
    .sort((a, b) => SIZE_OPTIONS.indexOf(a) - SIZE_OPTIONS.indexOf(b))
    .map((size) => ({ size, stock: Number(stock[size]) || 0 }));
  formData.append("sizes", JSON.stringify(sizes));

  // Images the product keeps, slot by slot; new files fill their slot
  formData.append("images", JSON.stringify(slots.map((slot) => slot?.url ?? null)));
  slots.forEach((slot, index) => {
    if (slot?.file) formData.append(`image${index + 1}`, slot.file);
  });
  return formData;
};

// A titled card holding part of the form
function Section({ title, note, children }) {
  return (
    <section className="card p-5 sm:p-6 flex flex-col gap-4">
      <div>
        <h2 className="font-display text-xl">{title}</h2>
        {note && <p className="text-sm text-muted mt-1">{note}</p>}
      </div>
      {children}
    </section>
  );
}

// A form control with its label above it
function Field({ label, children }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

// The add and edit forms. `onSubmit(formData)` resolves to true when saved.
function ProductForm({ product, submitLabel, onSubmit, cancelTo }) {
  const [values, setValues] = useState(() => ({
    ...EMPTY,
    ...Object.fromEntries(Object.keys(EMPTY).map((key) => [key, product?.[key] ?? EMPTY[key]])),
    price: product ? String(product.price) : "",
  }));
  // size -> stock, for the sizes the product comes in
  const [stock, setStock] = useState(() =>
    Object.fromEntries((product?.sizes ?? []).map((entry) => [entry.size, String(entry.stock)])),
  );
  const [slots, setSlots] = useState(() => slotsFrom(product?.image));
  const [saving, setSaving] = useState(false);

  const setValue = (key) => (event) => {
    const value = event.target.type === "checkbox" ? event.target.checked : event.target.value;
    setValues((prev) => ({ ...prev, [key]: value }));
  };

  const setSlot = (index, slot) =>
    setSlots((prev) => {
      if (prev[index]?.preview) URL.revokeObjectURL(prev[index].preview);
      return prev.map((current, i) => (i === index ? slot : current));
    });

  const chooseImage = (index, file) => {
    if (file) setSlot(index, { file, preview: URL.createObjectURL(file) });
  };

  const toggleSize = (size) =>
    setStock((prev) => {
      if (size in prev) {
        const next = { ...prev };
        delete next[size];
        return next;
      }
      return { ...prev, [size]: "0" };
    });

  const onSubmitHandler = async (event) => {
    event.preventDefault();
    if (!slots.some(Boolean)) {
      return toast.error("Add at least one image");
    }
    if (Object.keys(stock).length === 0) {
      return toast.error("Select at least one size");
    }
    setSaving(true);
    try {
      await onSubmit(toFormData(values, stock, slots));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={onSubmitHandler} className="flex flex-col gap-5 max-w-3xl">
      <Section title="Photos" note="The first photo is the one shoppers see first. Click a tile to choose or replace a photo.">
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {slots.map((slot, index) => (
            <div key={index} className="relative">
              <label
                htmlFor={`image${index + 1}`}
                className={`block aspect-4/5 rounded-xl overflow-hidden cursor-pointer transition-colors ${slot ? "bg-gray-100" : "border-2 border-dashed border-gray-300 hover:border-ink bg-gray-50"}`}
              >
                {slot ? (
                  <img className="w-full h-full object-cover" src={slot.preview || slot.url} alt={`Image ${index + 1}`} />
                ) : (
                  <span className="w-full h-full flex flex-col items-center justify-center gap-1 text-muted text-xs">
                    <ImageIcon className="w-6 h-6" />
                    <span className="hidden sm:inline">Add photo</span>
                    <span className="sr-only">Image {index + 1}</span>
                  </span>
                )}
                <input
                  onChange={(event) => {
                    chooseImage(index, event.target.files[0]);
                    event.target.value = "";
                  }}
                  type="file"
                  accept="image/*"
                  id={`image${index + 1}`}
                  hidden
                />
              </label>
              {index === 0 && slot && <span className="pill absolute left-2 bottom-2 bg-white/90 text-ink">Main</span>}
              {slot && (
                <button
                  type="button"
                  onClick={() => setSlot(index, null)}
                  className="absolute top-1.5 right-1.5 w-7 h-7 flex items-center justify-center rounded-full bg-white/90 text-ink shadow-sm hover:bg-white cursor-pointer"
                  aria-label={`Remove image ${index + 1}`}
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Basics">
        <Field label="Product name">
          <input onChange={setValue("name")} value={values.name} className="field" type="text" placeholder="e.g. Women's linen shirt" required />
        </Field>
        <Field label="Description">
          <textarea onChange={setValue("description")} value={values.description} className="field" rows={4} placeholder="What it is, how it feels, what to wear it with" required />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label="Category">
            <select onChange={setValue("category")} value={values.category} className="field cursor-pointer">
              <option value="Men">Men</option>
              <option value="Women">Women</option>
              <option value="Kids">Kids</option>
            </select>
          </Field>
          <Field label="Sub category">
            <select onChange={setValue("subCategory")} value={values.subCategory} className="field cursor-pointer">
              <option value="Topwear">Topwear</option>
              <option value="Bottomwear">Bottomwear</option>
              <option value="Winterwear">Winterwear</option>
            </select>
          </Field>
          <Field label={`Price (${currency})`}>
            <input onChange={setValue("price")} value={values.price} className="field" type="number" min="1" step="any" placeholder="999" required />
          </Field>
        </div>
      </Section>

      <Section title="Sizes and stock" note="Pick the sizes it comes in, then enter how many of each are in stock.">
        <div className="flex flex-wrap gap-3">
          {SIZE_OPTIONS.map((size) => {
            const selected = size in stock;
            return (
              <div key={size} className="flex flex-col items-stretch gap-2 w-18">
                <button
                  type="button"
                  onClick={() => toggleSize(size)}
                  aria-pressed={selected}
                  className={`h-11 rounded-full border text-sm font-medium cursor-pointer transition-colors ${selected ? "bg-ink text-paper border-ink" : "bg-white text-gray-600 border-gray-300 hover:border-ink"}`}
                >
                  {size}
                </button>
                {selected && (
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={stock[size]}
                    onChange={(event) => setStock((prev) => ({ ...prev, [size]: event.target.value }))}
                    className="field px-2 py-2 text-center"
                    aria-label={`Stock for size ${size}`}
                    required
                  />
                )}
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="Product details" note="Optional. Shown under the description on the product page.">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {DETAIL_FIELDS.map(([key, label, placeholder]) => (
            <Field key={key} label={label}>
              <input onChange={setValue(key)} value={values[key]} className="field" type="text" placeholder={placeholder} />
            </Field>
          ))}
        </div>
        <Field label="Care instructions">
          <textarea onChange={setValue("care")} value={values.care} className="field" placeholder="e.g. Machine wash cold, do not tumble dry" rows={3} />
        </Field>
      </Section>

      <label className="card p-5 sm:p-6 flex items-start gap-3 cursor-pointer">
        <input type="checkbox" id="bestseller" checked={values.bestSeller} onChange={setValue("bestSeller")} className="mt-0.5 w-5 h-5 accent-ink cursor-pointer" />
        <span>
          <span className="block text-sm font-semibold">Best seller</span>
          <span className="block text-sm text-muted mt-0.5">Show it in the Best sellers row on the home page.</span>
        </span>
      </label>

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button type="submit" disabled={saving} className="btn btn-primary">
          {saving ? "Saving…" : submitLabel}
        </button>
        {cancelTo && <Link to={cancelTo} className="btn btn-ghost">Cancel</Link>}
      </div>
    </form>
  );
}

export default ProductForm;
