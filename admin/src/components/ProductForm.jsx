import React, { useState } from "react";
import { toast } from "react-toastify";
import { assets } from "../assets/assets";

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

// The add and edit forms. `onSubmit(formData)` resolves to true when saved.
function ProductForm({ product, submitLabel, onSubmit }) {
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
    <form onSubmit={onSubmitHandler} className="flex flex-col w-full items-start gap-3 ">
      <div>
        <p className="mb-2">Images <span className="text-xs text-gray-500">(click to choose or replace, × to remove)</span></p>

        <div className="flex gap-2 ">
          {slots.map((slot, index) => (
            <div key={index} className="relative">
              <label htmlFor={`image${index + 1}`}>
                <img
                  className="w-20 h-20 object-cover cursor-pointer"
                  src={slot ? slot.preview || slot.url : assets.upload_area}
                  alt={`Image ${index + 1}`}
                />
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
              {slot && (
                <button
                  type="button"
                  onClick={() => setSlot(index, null)}
                  className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-black text-white text-xs leading-none cursor-pointer"
                  aria-label={`Remove image ${index + 1}`}
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="w-full">
        <p className="mb-2">Product name</p>
        <input
          onChange={setValue("name")}
          value={values.name}
          className="w-full max-w-[500px] px-3 py-2"
          type="text"
          placeholder="Type here"
          required
        />
      </div>

      <div className="w-full">
        <p className="mb-2">Product description</p>
        <textarea
          onChange={setValue("description")}
          value={values.description}
          className="w-full max-w-[500px] px-3 py-2"
          rows={4}
          placeholder="Write content here"
          required
        />
      </div>

      <div className="flex flex-col sm:flex-row gap-2 w-full sm:gap-8">
        <div>
          <p className="mb-2">Product category</p>
          <select aria-label="Product category" onChange={setValue("category")} value={values.category} className="w-full px-3 py-2 ">
            <option value="Men">Men</option>
            <option value="Women">Women</option>
            <option value="Kids">Kids</option>
          </select>
        </div>

        <div>
          <p className="mb-2">Sub category</p>
          <select aria-label="Sub category" onChange={setValue("subCategory")} value={values.subCategory} className="w-full px-3 py-2">
            <option value="Topwear">Topwear</option>
            <option value="Bottomwear">Bottomwear</option>
            <option value="Winterwear">Winterwear</option>
          </select>
        </div>

        <div>
          <p className="mb-2">Product Price</p>
          <input
            onChange={setValue("price")}
            value={values.price}
            className="w-full px-3 py-2 sm:w-[120px]"
            type="number"
            min="1"
            step="any"
            placeholder="25"
            required
          />
        </div>
      </div>

      <div>
        <p className="mb-2">Sizes and stock</p>
        <div className="flex flex-wrap gap-3">
          {SIZE_OPTIONS.map((size) => {
            const selected = size in stock;
            return (
              <div key={size} className="flex flex-col items-stretch gap-1 w-16">
                <button
                  type="button"
                  onClick={() => toggleSize(size)}
                  aria-pressed={selected}
                  className={`${selected ? "bg-black text-white border-black" : "bg-white text-gray-600 border-gray-300 hover:border-black"} border rounded py-1 cursor-pointer`}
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
                    className="w-full px-1 py-0.5 text-sm text-center"
                    aria-label={`Stock for size ${size}`}
                    required
                  />
                )}
              </div>
            );
          })}
        </div>
        <p className="text-xs text-gray-500 mt-1">Click the sizes it comes in, then enter how many of each are in stock.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-[500px]">
        {DETAIL_FIELDS.map(([key, label, placeholder]) => (
          <div key={key}>
            <p className="mb-2">{label} <span className="text-xs text-gray-500">(optional)</span></p>
            <input
              onChange={setValue(key)}
              value={values[key]}
              className="w-full px-3 py-2"
              type="text"
              placeholder={placeholder}
            />
          </div>
        ))}
      </div>

      <div className="w-full">
        <p className="mb-2">Care instructions <span className="text-xs text-gray-500">(optional)</span></p>
        <textarea
          onChange={setValue("care")}
          value={values.care}
          className="w-full max-w-[500px] px-3 py-2"
          placeholder="e.g. Machine wash cold, do not tumble dry"
          rows={3}
        />
      </div>

      <div className="flex gap-2 mt-2">
        <input type="checkbox" id="bestseller" checked={values.bestSeller} onChange={setValue("bestSeller")} />
        <label className="cursor-pointer" htmlFor="bestseller">
          Add to bestseller
        </label>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="w-28 py-3 mt-4 bg-black text-white cursor-pointer transition-transform duration-150 active:scale-95 disabled:bg-gray-400"
      >
        {saving ? "SAVING…" : submitLabel}
      </button>
    </form>
  );
}

export default ProductForm;
