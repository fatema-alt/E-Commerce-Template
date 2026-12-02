"use client";
import { useToastState } from "@/components/admin/toast-provider";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { PendingProductImages } from "@/components/catalog/pending-product-images";
import { MediaUpload } from "@/components/catalog/media-upload";
import {
  api as catalogApi,
  json as catalogJson,
} from "@/components/catalog/catalog-ui";
import dynamic from "next/dynamic";
import { ProductEditorSection } from "./product-editor-section";
import { ProductGalleryManager } from "./product-gallery-manager";
import { ProductOptionsEditor } from "./product-options-editor";
import { ProductList } from "@/components/catalog/product-list";
import { CatalogAudit } from "@/components/catalog/catalog-audit";
import {
  ProductFields,
  extraDefaults,
  extraFromProduct,
  extraPayload,
} from "@/components/catalog/product-fields";
import {
  Modal,
  useCatalogRole,
  useConfirm,
  useUnsavedChanges,
} from "@/components/catalog/catalog-ui";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Trash2, Plus } from "lucide-react";

const ProductRichEditor = dynamic(() => import("./product-rich-editor"), {
  ssr: false,
  loading: () => (
    <div className="product-rich-loading">Loading description editor...</div>
  ),
});

type Category = {
  id: string;
  name: string;
  isActive: boolean;
};

type ProductVariant = {
  id: string;
  name: string;
  sku: string;
  attributes: Record<string, string>;
  price: string;
  salePrice: string | null;
  isActive: boolean;
  isDefault: boolean;
  barcode?: string | null;
  costPrice?: string | null;
  weight?: string | null;
  length?: string | null;
  width?: string | null;
  height?: string | null;
  inventory?: {
    quantity: number;
    reserved: number;
  } | null;
};

export type Product = {
  type: string;
  currency: string;
  isVisible: boolean;
  isFeatured: boolean;
  createdAt: string;
  updatedAt: string;
  id: string;
  name: string;
  slug: string;
  sku: string;
  description: string | null;
  brand?: string | null;
  shortDescription?: string | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
  price: string;
  salePrice: string | null;
  stock: number;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  inventory: { quantity: number; reserved: number; lowStockAt: number } | null;
  availableStock: number;
  isActive: boolean;
  categoryId: string;
  category: { id: string; name: string };
  images?: {
    id: string;
    url: string;
    altText: string | null;
    isPrimary: boolean;
    sortOrder: number;
  }[];
  variants?: ProductVariant[];
};

type ProductImage = {
  id: string;
  productId: string;
  url: string;
  altText: string | null;
  isPrimary: boolean;
  sortOrder: number;
  variantId?: string | null;
};

type StockMovement = {
  id: string;
  type: string;
  quantity: number;
  beforeQty: number;
  afterQty: number;
  reason: string | null;
  createdAt: string;
};
type StockAction = {
  product: Product;
  variant?: ProductVariant;
  type: "IN" | "OUT";
};
type FormData = {
  name: string;
  slug: string;
  sku: string;
  description: string;
  brand: string;
  shortDescription: string;
  metaTitle: string;
  metaDescription: string;
  price: string;
  salePrice: string;
  stock: string;
  categoryId: string;
  isActive: boolean;
};
type VariantForm = {
  stock: string;
  name: string;
  sku: string;
  price: string;
  salePrice: string;
  attributes: string;
  isActive: boolean;
  isDefault: boolean;
  barcode: string;
  costPrice: string;
  weight: string;
  length: string;
  width: string;
  height: string;
};

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
const MEDIA_ORIGIN = new URL(API).origin;

function imageSrc(url: string) {
  return new URL(url, MEDIA_ORIGIN).toString();
}

const initialForm: FormData = {
  name: "",
  slug: "",
  sku: "",
  description: "",
  brand: "",
  shortDescription: "",
  metaTitle: "",
  metaDescription: "",
  price: "",
  salePrice: "",
  stock: "0",
  categoryId: "",
  isActive: false,
};

const initialVariantForm: VariantForm = {
  isDefault: false,
  barcode: "",
  costPrice: "",
  weight: "",
  length: "",
  width: "",
  height: "",
  stock: "0",
  name: "",
  sku: "",
  price: "",
  salePrice: "",
  attributes: '{\n  "size": "M",\n  "color": "Black"\n}',
  isActive: true,
};

function productForm(product: Product): FormData {
  return {
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    description: product.description ?? "",
    brand: product.brand ?? "",
    shortDescription: product.shortDescription ?? "",
    metaTitle: product.metaTitle ?? "",
    metaDescription: product.metaDescription ?? "",
    price: product.price,
    salePrice: product.salePrice ?? "",
    stock: String(product.stock),
    categoryId: product.categoryId,
    isActive: product.isActive,
  };
}
export default function ProductsPage({
  createMode = false,
  initialProduct,
}: {
  createMode?: boolean;
  initialProduct?: Product;
}) {
  const router = useRouter();
  const [revision, setRevision] = useState(0);
  const [extra, setExtra] = useState(() =>
    initialProduct ? extraFromProduct(initialProduct) : extraDefaults,
  );
  const [baseline] = useState(() =>
    JSON.stringify({
      form: initialProduct ? productForm(initialProduct) : initialForm,
      extra: initialProduct ? extraFromProduct(initialProduct) : extraDefaults,
    }),
  );
  const { canEdit, role } = useCatalogRole();
  const { confirm, confirmation } = useConfirm();
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState<FormData>(() =>
    initialProduct ? productForm(initialProduct) : initialForm,
  );
  const [editingId, setEditingId] = useState<string | null>(
    initialProduct?.id ?? null,
  );
  const [editingVersion, setEditingVersion] = useState<string | null>(
    initialProduct?.updatedAt ?? null,
  );
  const [showForm, setShowForm] = useState(createMode);
  const [editorKey, setEditorKey] = useState(0);
  const leftCreatePageRef = useRef(false);
  const [skuTouched, setSkuTouched] = useState(Boolean(initialProduct?.sku));
  const [categorySearch, setCategorySearch] = useState("");
  const [saving, setSaving] = useState(false);
  const savePending = useRef(false);
  const [uploadProgress, setUploadProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [pendingImages, setPendingImages] = useState<File[]>([]);
  const [error, setError] = useToastState("error");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [, setSuccess] = useToastState("success");
  const [stockAction, setStockAction] = useState<StockAction | null>(null);
  const [stockQuantity, setStockQuantity] = useState("1");
  const [stockReason, setStockReason] = useState("");
  const [stockReference, setStockReference] = useState("");
  const [stockSaving, setStockSaving] = useState(false);
  const [stockInlineError, setStockInlineError] = useState("");
  const [simpleInventory, setSimpleInventory] = useState<{
    quantity: number;
    reserved: number;
    lowStockAt: number;
  } | null>(initialProduct?.inventory ?? null);
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [images, setImages] = useState<ProductImage[]>(() =>
    (initialProduct?.images ?? []).map((image) => ({
      ...image,
      productId: initialProduct!.id,
    })),
  );
  const [imagesLoading, setImagesLoading] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useToastState("error");
  const [, setImageSuccess] = useToastState("success");

  // Variants
  const [variants, setVariants] = useState<ProductVariant[]>(
    initialProduct?.variants ?? [],
  );
  const [variantLoading, setVariantLoading] = useState(false);
  const [variantBusy, setVariantBusy] = useState(false);
  const [variantError, setVariantError] = useToastState("error");
  const [, setVariantSuccess] = useToastState("success");
  const [variantModal, setVariantModal] = useState(false);
  const [variantSearch, setVariantSearch] = useState("");
  const [variantPrice, setVariantPrice] = useState("");
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [editingVariantStock, setEditingVariantStock] = useState<{
    quantity: number;
    reserved: number;
  } | null>(null);
  const [variantForm, setVariantForm] =
    useState<VariantForm>(initialVariantForm);
  const [variantInlineError, setVariantInlineError] = useState("");
  const [, setVariantFormError] = useToastState("error");

  const loadProducts = useCallback(async () => {
    setRevision((value) => value + 1);
  }, []);
  useUnsavedChanges(
    showForm &&
      (pendingImages.length > 0 ||
        JSON.stringify({ form, extra }) !== baseline),
  );
  useEffect(() => {
    async function loadCategories() {
      try {
        const response = await authenticatedFetch(`${API}/categories/tree`);
        if (!response.ok) throw new Error("Failed to load categories");
        const tree: (Category & { children?: Category[] })[] =
          await response.json();
        const flatten = (
          nodes: (Category & { children?: Category[] })[],
          depth = 0,
        ): Category[] =>
          nodes.flatMap((node) => [
            {
              id: node.id,
              name: "— ".repeat(depth) + node.name,
              isActive: node.isActive,
            },
            ...flatten(node.children ?? [], depth + 1),
          ]);
        setCategories(flatten(tree));
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load categories",
        );
      }
    }
    void loadCategories();
  }, [setError]);

  const loadImages = useCallback(
    async (productId: string) => {
      setImagesLoading(true);
      setImageError("");
      try {
        const response = await authenticatedFetch(
          `${API}/products/${productId}/images`,
          { cache: "no-store" },
        );
        if (!response.ok) throw new Error("Could not load product images");
        const result: ProductImage[] = await response.json();
        setImages(result);
      } catch (err) {
        setImageError(
          err instanceof Error ? err.message : "Image loading failed",
        );
      } finally {
        setImagesLoading(false);
      }
    },
    [setImageError],
  );

  const loadVariants = useCallback(
    async (productId: string) => {
      setVariantLoading(true);
      setVariantError("");
      try {
        const response = await authenticatedFetch(
          `${API}/products/${productId}/variants`,
          { cache: "no-store" },
        );
        if (!response.ok) throw new Error("Could not load variants");
        setVariants(await response.json());
      } catch (err) {
        setVariants([]);
        setVariantError(
          err instanceof Error ? err.message : "Variant loading failed",
        );
      } finally {
        setVariantLoading(false);
      }
    },
    [setVariantError],
  );

  async function readApiError(response: Response, fallback: string) {
    const data = await response.json().catch(() => ({}));
    const raw = Array.isArray(data?.message)
      ? data.message.map(String).filter(Boolean).join(", ")
      : typeof data?.message === "string" && data.message.trim()
        ? data.message.trim()
        : typeof data?.error === "string" && data.error.trim()
          ? data.error.trim()
          : "";
    return raw || fallback;
  }

  const imageMutation = useRef(false);
  async function reorderImages(ids: string[]) {
    if (!editingId || imageMutation.current || imageBusy) return;
    imageMutation.current = true;
    setImageBusy(true);
    setImageError("");
    try {
      await catalogApi(
        "/products/" + editingId + "/images/order",
        catalogJson("PATCH", { imageIds: ids }),
      );
      await loadImages(editingId);
      setImageSuccess("Image order saved. The first image is primary.");
    } catch (error) {
      setImageError(
        error instanceof Error ? error.message : "Could not reorder images",
      );
    } finally {
      imageMutation.current = false;
      setImageBusy(false);
    }
  }

  async function setPrimaryImage(imageId: string) {
    if (!editingId || imageBusy) return;
    setImageBusy(true);
    setImageError("");
    setImageSuccess("");
    try {
      const response = await authenticatedFetch(
        `${API}/products/${editingId}/images/${imageId}/primary`,
        { method: "PATCH" },
      );
      if (!response.ok) throw new Error("Could not set primary image");
      setImageSuccess("Primary image updated");
      await loadImages(editingId);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setImageBusy(false);
    }
  }

  async function updateImage(
    imageId: string,
    changes: {
      altText?: string;
      sortOrder?: number;
      variantId?: string | null;
    },
  ) {
    if (!editingId || imageBusy) return false;
    setImageBusy(true);
    setImageError("");
    try {
      await catalogApi(
        "/products/" + editingId + "/images/" + imageId,
        catalogJson("PATCH", changes),
      );
      setImageSuccess("Image details updated");
      await loadImages(editingId);
      return true;
    } catch (error) {
      setImageError(
        error instanceof Error ? error.message : "Image update failed",
      );
      return false;
    } finally {
      setImageBusy(false);
    }
  }

  async function replaceImage(imageId: string, file: File) {
    if (!editingId || imageBusy) return;
    setImageBusy(true);
    setImageError("");
    try {
      const body = new globalThis.FormData();
      body.append("file", file);
      await catalogApi(
        "/products/" + editingId + "/images/" + imageId + "/replace",
        { method: "POST", body },
      );
      setImageSuccess("Image replaced");
      await loadImages(editingId);
    } catch (error) {
      setImageError(
        error instanceof Error ? error.message : "Image replacement failed",
      );
    } finally {
      setImageBusy(false);
    }
  }

  async function deleteImage(imageId: string) {
    if (
      !editingId ||
      imageBusy ||
      !(await confirm("Remove this image from the gallery?"))
    )
      return;
    setImageBusy(true);
    setImageError("");
    setImageSuccess("");
    try {
      const response = await authenticatedFetch(
        `${API}/products/${editingId}/images/${imageId}`,
        { method: "DELETE" },
      );
      if (!response.ok)
        throw new Error(
          await readApiError(response, "Could not delete image"),
        );
      setImageSuccess("Image removed from gallery");
      await loadImages(editingId);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setImageBusy(false);
    }
  }

  // ---------- Variants ----------
  function openVariantModal(variant?: ProductVariant) {
    setVariantFormError("");
    setVariantInlineError("");
    if (variant) {
      setEditingVariantId(variant.id);
      setEditingVariantStock({
        quantity: variant.inventory?.quantity ?? 0,
        reserved: variant.inventory?.reserved ?? 0,
      });
      setVariantForm({
        isDefault: variant.isDefault,
        barcode: variant.barcode ?? "",
        costPrice: variant.costPrice ?? "",
        weight: variant.weight ?? "",
        length: variant.length ?? "",
        width: variant.width ?? "",
        height: variant.height ?? "",
        stock: String(variant.inventory?.quantity ?? 0),
        name: variant.name,
        sku: variant.sku,
        price: variant.price,
        salePrice: variant.salePrice ?? "",
        attributes: JSON.stringify(variant.attributes ?? {}, null, 2),
        isActive: variant.isActive,
      });
    } else {
      setEditingVariantId(null);
      setEditingVariantStock(null);
      setVariantForm({ ...initialVariantForm, price: form.price });
    }
    setVariantModal(true);
  }

  function closeVariantModal() {
    if (variantBusy) return;
    setVariantModal(false);
    setEditingVariantId(null);
    setEditingVariantStock(null);
    setVariantFormError("");
    setVariantInlineError("");
  }

  function showVariantError(message: string) {
    setVariantInlineError(message);
    setVariantFormError(message);
  }

  async function saveVariant(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingId || variantBusy) return;

    const name = variantForm.name.trim();
    const sku = variantForm.sku.trim();
    const stock = Number(variantForm.stock);
    const price = Number(variantForm.price);
    const salePrice =
      variantForm.salePrice.trim() === ""
        ? null
        : Number(variantForm.salePrice);

    const minStock = editingVariantId ? (editingVariantStock?.reserved ?? 0) : 0;
    if (
      variantForm.stock.trim() === "" ||
      !Number.isSafeInteger(stock) ||
      stock < minStock
    )
      return showVariantError(
        editingVariantId
          ? `Stock quantity must be a whole number of at least ${minStock} (reserved units)`
          : "Opening stock must be a non-negative whole number",
      );
    if (name.length < 1) return showVariantError("Variant name is required");
    if (!sku) return showVariantError("Variant SKU is required");
    if (variantForm.price.trim() === "" || !Number.isFinite(price) || price < 0)
      return showVariantError("Enter a valid price");
    if (
      salePrice !== null &&
      (!Number.isFinite(salePrice) || salePrice < 0 || salePrice > price)
    )
      return showVariantError(
        "Sale price must be between 0 and the regular price",
      );

    let attributes: Record<string, string>;
    try {
      const parsed = JSON.parse(variantForm.attributes || "{}");
      if (
        parsed === null ||
        typeof parsed !== "object" ||
        Array.isArray(parsed)
      )
        throw new Error();
      attributes = Object.fromEntries(
        Object.entries(parsed as Record<string, unknown>).map(([k, v]) => [
          k,
          String(v),
        ]),
      );
    } catch {
      return showVariantError(
        'Attributes must be a valid JSON object, e.g. {"size":"M","color":"Black"}',
      );
    }

    setVariantBusy(true);
    setVariantFormError("");
    setVariantInlineError("");
    setVariantError("");
    setVariantSuccess("");
    try {
      const url = editingVariantId
        ? `${API}/products/${editingId}/variants/${editingVariantId}`
        : `${API}/products/${editingId}/variants`;
      const response = await authenticatedFetch(url, {
        method: editingVariantId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          sku,
          price: variantForm.price,
          salePrice: variantForm.salePrice || null,
          attributes,
          isActive: variantForm.isActive,
          isDefault: variantForm.isDefault,
          barcode: variantForm.barcode || null,
          costPrice: variantForm.costPrice || null,
          weight: variantForm.weight || null,
          length: variantForm.length || null,
          width: variantForm.width || null,
          height: variantForm.height || null,
          ...(!editingVariantId ? { stock } : {}),
        }),
      });
      if (!response.ok)
        throw new Error(await readApiError(response, "Failed to save variant"));
      if (editingVariantId && editingVariantStock) {
        const delta = stock - editingVariantStock.quantity;
        if (delta !== 0) {
          const adjustRes = await authenticatedFetch(
            `${API}/products/${editingId}/variants/${editingVariantId}/stock-adjustments`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                type: delta > 0 ? "IN" : "OUT",
                quantity: Math.abs(delta),
                reason: "Stock updated from variant editor",
              }),
            },
          );
          if (!adjustRes.ok) {
            await loadVariants(editingId);
            throw new Error(
              await readApiError(adjustRes, "Variant updated, but stock update failed"),
            );
          }
        }
      }
      setVariantSuccess(
        editingVariantId
          ? "Variant updated successfully"
          : "Variant created successfully",
      );
      setVariantModal(false);
      setEditingVariantId(null);
      setEditingVariantStock(null);
      await loadVariants(editingId);
    } catch (err) {
      showVariantError(
        err instanceof Error ? err.message : "Failed to save variant",
      );
    } finally {
      setVariantBusy(false);
    }
  }

  async function deleteVariant(variant: ProductVariant) {
    if (
      !editingId ||
      variantBusy ||
      !(await confirm(
        `Deactivate variant "${variant.name}"? Stock history will be retained.`,
      ))
    )
      return;
    setVariantBusy(true);
    setVariantError("");
    setVariantSuccess("");
    try {
      const response = await authenticatedFetch(
        `${API}/products/${editingId}/variants/${variant.id}`,
        { method: "DELETE" },
      );
      if (!response.ok)
        throw new Error(
          await readApiError(response, "Failed to delete variant"),
        );
      setVariantSuccess("Variant deleted successfully");
      await loadVariants(editingId);
    } catch (err) {
      setVariantError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setVariantBusy(false);
    }
  }

  async function generateVariants() {
    if (
      !editingId ||
      !(await confirm(
        "Generate all saved option combinations with zero opening stock? Existing combinations will be skipped.",
      ))
    )
      return;
    setVariantBusy(true);
    setVariantError("");
    try {
      const result = await catalogApi<{
        results: { name: string; success: boolean; error?: string }[];
      }>(
        "/products/" + editingId + "/variants/generate",
        catalogJson("POST", { skuPrefix: form.sku }),
      );
      setVariantSuccess(
        result.results.filter((row) => row.success).length +
          " combinations completed",
      );
      setVariantError(
        result.results
          .filter((row) => !row.success)
          .map((row) => row.name + ": " + row.error)
          .join("; "),
      );
      await loadVariants(editingId);
    } catch (error) {
      setVariantError(
        error instanceof Error ? error.message : "Generation failed",
      );
    } finally {
      setVariantBusy(false);
    }
  }
  async function bulkVariantPrice() {
    if (
      !editingId ||
      !(await confirm(
        "Set the regular price of all variants to " +
          variantPrice +
          "? Invalid sale-price relationships will be reported.",
      ))
    )
      return;
    setVariantBusy(true);
    setVariantError("");
    try {
      const results: { success: boolean; error?: string }[] = [];
      for (let index = 0; index < variants.length; index += 100) {
        const result = await catalogApi<{ results: typeof results }>(
          "/products/" + editingId + "/variants/bulk",
          catalogJson("POST", {
            ids: variants.slice(index, index + 100).map((row) => row.id),
            price: variantPrice,
          }),
        );
        results.push(...result.results);
      }
      setVariantSuccess(
        results.filter((row) => row.success).length + " variants updated",
      );
      setVariantError(
        results
          .filter((row) => !row.success)
          .map((row) => row.error)
          .join("; "),
      );
      await loadVariants(editingId);
    } catch (error) {
      setVariantError(
        error instanceof Error ? error.message : "Bulk update failed",
      );
    } finally {
      setVariantBusy(false);
    }
  }

  const clearEditorState = useCallback(() => {
    setError("");
    setFieldErrors({});
    setPendingImages([]);
    setImages([]);
    setSimpleInventory(null);
    setUploadProgress(null);
    setExtra(extraDefaults);
    setForm(initialForm);
    setCategorySearch("");
    setSkuTouched(false);
    setEditingId(null);
    setEditingVersion(null);
    setVariants([]);
    setVariantModal(false);
    setVariantSearch("");
    setVariantPrice("");
    setEditingVariantId(null);
    setEditingVariantStock(null);
    setVariantForm(initialVariantForm);
    setVariantInlineError("");
    setVariantError("");
    setVariantSuccess("");
    setShowForm(true);
    setEditorKey((value) => value + 1);
  }, [setError, setVariantError, setVariantSuccess]);

  useEffect(() => {
    if (!createMode || initialProduct) return;
    if (leftCreatePageRef.current) {
      leftCreatePageRef.current = false;
      clearEditorState();
    }
    return () => {
      leftCreatePageRef.current = true;
    };
  }, [createMode, initialProduct, clearEditorState]);

  useEffect(() => {
    if (!createMode || initialProduct) return;
    const handleReset = () => {
      const dirty =
        !editingId &&
        (pendingImages.length > 0 ||
          JSON.stringify({ form, extra }) !== baseline);
      if (dirty && !window.confirm("Start a new product and discard unsaved changes?")) {
        return;
      }
      clearEditorState();
      setSuccess("");
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    window.addEventListener("commerce:reset-add-product", handleReset);
    return () => {
      window.removeEventListener("commerce:reset-add-product", handleReset);
    };
  }, [
    createMode,
    initialProduct,
    editingId,
    pendingImages.length,
    form,
    extra,
    baseline,
    clearEditorState,
    setSuccess,
  ]);

  function resetForm() {
    clearEditorState();
    if (createMode) {
      router.push("/products");
      return;
    }
    setShowForm(false);
  }

  const fieldLabels: Record<string, string> = {
    name: "Product Name",
    slug: "Slug",
    sku: "SKU",
    description: "Description",
    categoryId: "Category",
    price: "Regular Price",
    salePrice: "Sale Price",
    stock: "Stock Quantity",
  };

  async function saveProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || savePending.current) return;
    const wasEditing = Boolean(editingId);
    const submitter = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null;
    const requestedStatus =
      submitter?.name === "intent" ? submitter.value : extra.status;
    const errors: Record<string, string> = {};
    if (form.name.trim().length < 2 || form.name.length > 200)
      errors.name = "Use a product name of 2–200 characters.";
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug) || form.slug.length > 200)
      errors.slug =
        "Use lowercase letters, numbers and single hyphens (up to 200 characters).";
    if (!form.sku.trim() || form.sku.length > 100)
      errors.sku = "Enter a unique SKU of up to 100 characters.";
    if (form.description.length > 50000)
      errors.description = "Description exceeds the 50,000 character limit.";
    if (!form.categoryId) errors.categoryId = "Select a category.";
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(form.price))
      errors.price =
        "Enter a non-negative price with at most two decimal places.";
    if (
      form.salePrice &&
      (!/^\d{1,10}(\.\d{1,2})?$/.test(form.salePrice) ||
        Number(form.salePrice) > Number(form.price))
    )
      errors.salePrice =
        "Sale price must be a valid amount no greater than regular price.";
    if (
      !editingId &&
      extra.trackInventory &&
      extra.type === "SIMPLE" &&
      (!form.stock.trim() ||
        !Number.isSafeInteger(Number(form.stock)) ||
        Number(form.stock) < 0 ||
        Number(form.stock) > 2147483647)
    )
      errors.stock = "Enter a non-negative whole-number opening quantity.";
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      setError("Correct the highlighted product fields.");
      requestAnimationFrame(() => {
        const field = document.querySelector<HTMLElement>(
          '#product-editor [aria-invalid="true"]',
        );
        const details = field?.closest("details");
        if (details) details.open = true;
        field?.focus();
        field?.scrollIntoView({ block: "center", behavior: "smooth" });
      });
      return;
    }
    savePending.current = true;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const payload = {
        name: form.name.trim(),
        slug: form.slug.trim(),
        sku: form.sku.trim(),
        description: form.description,
        brand: form.brand.trim() || null,
        shortDescription: form.shortDescription.trim() || null,
        metaTitle: form.metaTitle.trim() || null,
        metaDescription: form.metaDescription.trim() || null,
        price: form.price,
        salePrice: form.salePrice || null,
        ...(!editingId
          ? {
              stock:
                extra.trackInventory && extra.type === "SIMPLE"
                  ? Number(form.stock)
                  : 0,
            }
          : { expectedUpdatedAt: editingVersion }),
        categoryId: form.categoryId,
        ...extraPayload({ ...extra, status: requestedStatus }),
      };
      const response = await authenticatedFetch(
        editingId ? `${API}/products/${editingId}` : `${API}/products`,
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (!response.ok)
        throw new Error(await readApiError(response, "Failed to save product"));
      const saved: Product = await response.json();
      // Preserve the saved ID/version so retrying an image never creates another product.
      setEditingId(saved.id);
      setEditingVersion(saved.updatedAt);
      setSimpleInventory(
        saved.inventory ?? {
          quantity: saved.stock ?? Number(form.stock || 0),
          reserved: 0,
          lowStockAt: 5,
        },
      );
      const remaining = [...pendingImages];
      if (remaining.length)
        setUploadProgress({ done: 0, total: remaining.length });
      while (remaining.length) {
        const body = new FormData();
        body.append("file", remaining[0]);
        try {
          const upload = await authenticatedFetch(
            API + "/products/" + saved.id + "/images",
            {
              method: "POST",
              body,
              signal: AbortSignal.timeout(60000),
            },
          );
          if (!upload.ok)
            throw new Error(await readApiError(upload, "Image upload failed"));
        } catch (error) {
          setPendingImages([...remaining]);

          void loadImages(saved.id);
          throw new Error(
            "Product saved. " +
              remaining.length +
              " image(s) still need uploading. Save again to retry. " +
              (error instanceof Error ? error.message : "Image upload failed"),
          );
        }
        remaining.shift();
        setUploadProgress({
          done: pendingImages.length - remaining.length,
          total: pendingImages.length,
        });
        setPendingImages([...remaining]);
      }
      if (!wasEditing && extra.type === "VARIABLE") {
        setSuccess("Product saved — you can now add or generate variants.");
        router.push(`/products/${saved.id}/edit`);
      } else {
        setSuccess(
          wasEditing
            ? "Product updated successfully"
            : pendingImages.length
              ? "Product and images saved successfully"
              : "Product created successfully",
        );
        resetForm();
      }
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      savePending.current = false;
      setUploadProgress(null);
      setSaving(false);
    }
  }

  async function deleteProduct(product: Product) {
    if (
      !(await confirm(
        `Soft delete "${product.name}"? Inventory history will be retained.`,
      ))
    )
      return;
    setError("");
    setSuccess("");
    try {
      const response = await authenticatedFetch(
        `${API}/products/${product.id}`,
        { method: "DELETE" },
      );
      if (!response.ok)
        throw new Error(
          await readApiError(response, "Failed to delete product"),
        );
      setSuccess("Product deleted successfully");
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  }

  async function submitStockAdjustment(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    if (!stockAction || stockSaving) return;
    const quantity = Number(stockQuantity);
    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      const msg = "Enter a valid positive whole-number quantity";
      setStockInlineError(msg);
      setError(msg);
      return;
    }
    const availableStock = stockAction.variant
      ? Math.max(
          0,
          (stockAction.variant.inventory?.quantity ?? 0) -
            (stockAction.variant.inventory?.reserved ?? 0),
        )
      : stockAction.product.availableStock;
    if (stockAction.type === "OUT" && quantity > availableStock) {
      const msg = "Quantity exceeds available stock";
      setStockInlineError(msg);
      setError(msg);
      return;
    }
    setStockSaving(true);
    setStockInlineError("");
    setError("");
    setSuccess("");
    try {
      const endpoint = stockAction.variant
        ? `${API}/products/${stockAction.product.id}/variants/${stockAction.variant.id}/stock-adjustments`
        : `${API}/products/${stockAction.product.id}/stock-adjustments`;
      const response = await authenticatedFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: stockAction.type,
          quantity,
          reason: stockReason.trim() || undefined,
          referenceId: stockReference.trim() || undefined,
        }),
      });
      if (!response.ok)
        throw new Error(
          await readApiError(response, "Stock adjustment failed"),
        );
      setSuccess(
        `Stock ${stockAction.type === "IN" ? "increased" : "decreased"} successfully`,
      );
      if (stockAction.variant) {
        await loadVariants(stockAction.product.id);
      } else if (editingId === stockAction.product.id) {
        const delta = stockAction.type === "IN" ? quantity : -quantity;
        setSimpleInventory((prev) => ({
          quantity: Math.max(
            0,
            (prev?.quantity ?? Number(form.stock || 0)) + delta,
          ),
          reserved: prev?.reserved ?? 0,
          lowStockAt: prev?.lowStockAt ?? 5,
        }));
      }
      setStockAction(null);
      setStockQuantity("1");
      setStockReason("");
      await loadProducts();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Stock adjustment failed";
      setStockInlineError(msg);
      setError(msg);
    } finally {
      setStockSaving(false);
    }
  }

  function openStockModal(
    product: Product,
    type: "IN" | "OUT",
    variant?: ProductVariant,
  ) {
    setStockAction({ product, variant, type });
    setStockInlineError("");
    setStockQuantity("1");
    setStockReason("");
    setStockReference("");
  }

  function editedProductForStock(): Product | null {
    if (!editingId) return null;
    if (initialProduct && initialProduct.id === editingId) {
      const qty =
        simpleInventory?.quantity ??
        initialProduct.inventory?.quantity ??
        initialProduct.stock;
      const reserved =
        simpleInventory?.reserved ?? initialProduct.inventory?.reserved ?? 0;
      return {
        ...initialProduct,
        stock: qty,
        availableStock: Math.max(0, qty - reserved),
        inventory: {
          quantity: qty,
          reserved,
          lowStockAt:
            simpleInventory?.lowStockAt ??
            initialProduct.inventory?.lowStockAt ??
            5,
        },
      };
    }
    const qty = simpleInventory?.quantity ?? Number(form.stock || 0);
    const reserved = simpleInventory?.reserved ?? 0;
    return {
      id: editingId,
      name: form.name.trim() || "Product",
      availableStock: Math.max(0, qty - reserved),
      inventory: {
        quantity: qty,
        reserved,
        lowStockAt: simpleInventory?.lowStockAt ?? 5,
      },
    } as Product;
  }

  async function showStockHistory(product: Product) {
    setHistoryProduct(product);
    setMovements([]);
    setHistoryLoading(true);
    setError("");
    try {
      const response = await authenticatedFetch(
        `${API}/products/${product.id}/stock-movements`,
        { cache: "no-store" },
      );
      if (!response.ok) throw new Error("Failed to load stock history");
      setMovements(await response.json());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load stock history",
      );
    } finally {
      setHistoryLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-indigo-500";

  return (
    <div className="space-y-7">
      {confirmation}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-indigo-600">
            CATALOG / PRODUCTS
          </p>
          <h1 className="mt-2 text-3xl font-bold">
            {createMode
              ? editingId
                ? "Edit Product"
                : "Add Product"
              : "All Products"}
          </h1>
          <p className="mt-2 text-slate-500">
            Manage products, prices, categories and inventory.
          </p>
        </div>
        {createMode ? (
          <button
            type="button"
            onClick={async () => {
              if (
                (pendingImages.length === 0 &&
                  JSON.stringify({ form, extra }) === baseline) ||
                (await confirm("Discard unsaved product changes?"))
              )
                resetForm();
            }}
            className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-[#121A30] dark:text-slate-200 dark:hover:bg-white/5"
          >
            Back to All Products
          </button>
        ) : (
          canEdit && (
            <Link
              href="/products/add"
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700"
            >
              <Plus size={18} />
              Add New Product
            </Link>
          )
        )}
      </div>

      {createMode && role === "STAFF" && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">
          You do not have permission to edit products.
        </p>
      )}
      {createMode && role === "" && (
        <div
          aria-label="Loading product form"
          className="h-48 animate-pulse rounded-2xl bg-white dark:bg-[#121A30]"
        />
      )}
      {(createMode || showForm) && canEdit && (
        <form
          id="product-editor"
          onSubmit={saveProduct}
          noValidate
          autoComplete="off"
          className="product-editor"
        >
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700 dark:border-red-500/30 dark:bg-red-950/50 dark:text-red-300"
            >
              {error}
            </div>
          )}
          {Object.keys(fieldErrors).length > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-950/50 dark:text-red-300"
            >
              Correct the highlighted fields:{" "}
              {Object.keys(fieldErrors)
                .map((key) => fieldLabels[key] || key)
                .join(", ")}
              . Your changes have been kept.
            </div>
          )}
          <fieldset disabled={saving}>
            <div className="product-editor-layout">
              <div className="product-editor-main">
                <ProductEditorSection
                  title="Basic information"
                  description="Start with a clear product name, summary, and detailed description."
                >
                  <label className="product-name-field full space-y-2 text-sm font-medium">
                    Product Name
                    <input
                      className={inputClass}
                      required
                      minLength={2}
                      placeholder="e.g. Classic Cotton Polo Shirt"
                      aria-invalid={!!fieldErrors.name}
                      aria-describedby={
                        fieldErrors.name ? "product-error-name" : undefined
                      }
                      value={form.name}
                      onChange={(e) => {
                        const name = e.target.value;
                        const suggestedSku =
                          !editingId && !skuTouched && !form.sku
                            ? "DS-" +
                              crypto.randomUUID().slice(0, 8).toUpperCase()
                            : form.sku;
                        setForm((prev) => ({
                          ...prev,
                          name,
                          sku: suggestedSku,
                          slug:
                            editingId ||
                            (prev.slug &&
                              prev.slug !==
                                prev.name
                                  .toLowerCase()
                                  .trim()
                                  .replace(/[^a-z0-9]+/g, "-")
                                  .replace(/^-|-$/g, ""))
                              ? prev.slug
                              : name
                                  .toLowerCase()
                                  .trim()
                                  .replace(/[^a-z0-9]+/g, "-")
                                  .replace(/^-|-$/g, ""),
                        }));
                      }}
                    />
                    {fieldErrors.name && (
                      <span
                        id="product-error-name"
                        className="block text-xs text-red-700 dark:text-red-400"
                      >
                        {fieldErrors.name}
                      </span>
                    )}
                  </label>
                  <label className="space-y-2 text-sm font-medium md:col-span-2">
                    Short Description
                    <textarea
                      className={inputClass}
                      rows={2}
                      maxLength={500}
                      placeholder="Brief summary shown on product cards and search previews (optional)"
                      value={form.shortDescription}
                      onChange={(e) =>
                        setForm({ ...form, shortDescription: e.target.value })
                      }
                    />
                  </label>
                  <ProductRichEditor
                    key={editingId || `new-${editorKey}`}
                    value={form.description}
                    disabled={saving}
                    onChange={(description) =>
                      setForm((prev) => ({ ...prev, description }))
                    }
                  />
                  {fieldErrors.description && (
                    <p className="product-rich-error" role="alert">
                      {fieldErrors.description}
                    </p>
                  )}
                </ProductEditorSection>
                <ProductEditorSection
                  title="Media"
                  description="Upload JPG, PNG or WebP images up to 5 MB. Manage primary image and order in the gallery."
                >
                  <div className="md:col-span-2 space-y-5">
                    {(!editingId || pendingImages.length > 0) && (
                      <PendingProductImages
                        key={editingId || `new-${editorKey}`}
                        files={pendingImages}
                        progress={uploadProgress}
                        onChange={setPendingImages}
                        disabled={saving}
                      />
                    )}
                    {editingId && (
                      <>
                        <MediaUpload
                          productId={editingId}
                          onUploaded={() => {
                            void loadImages(editingId);
                            void loadProducts();
                          }}
                        />

                        <div className="flex items-center justify-between">
                          <h3 className="font-semibold">
                            Image gallery ({images.length})
                          </h3>
                          <button
                            type="button"
                            onClick={() => void loadImages(editingId)}
                            className="text-sm text-indigo-600"
                          >
                            Refresh gallery
                          </button>
                        </div>
                        {imageError && (
                          <div
                            role="alert"
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 dark:border-red-500/30 dark:bg-red-950/50 dark:text-red-300"
                          >
                            {imageError}
                          </div>
                        )}
                        {imagesLoading ? (
                          <p className="text-sm text-slate-500">
                            Loading images...
                          </p>
                        ) : images.length === 0 ? (
                          <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                            No images uploaded yet.
                          </div>
                        ) : (
                          <ProductGalleryManager
                            images={images}
                            variants={variants}
                            disabled={imageBusy || saving}
                            imageSrc={imageSrc}
                            onReorder={reorderImages}
                            onPrimary={setPrimaryImage}
                            onUpdate={updateImage}
                            onReplace={replaceImage}
                            onRemove={deleteImage}
                          />
                        )}
                      </>
                    )}
                  </div>
                </ProductEditorSection>
                <ProductEditorSection
                  title="Pricing"
                  description="Enter prices in BDT. Sale price cannot exceed the regular price."
                >
                  <label className="space-y-2 text-sm font-medium">
                    Regular Price (BDT)
                    <input
                      className={inputClass}
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      aria-invalid={!!fieldErrors.price}
                      aria-describedby={
                        fieldErrors.price ? "product-error-price" : undefined
                      }
                      value={form.price}
                      onChange={(e) =>
                        setForm({ ...form, price: e.target.value })
                      }
                    />
                    {fieldErrors.price && (
                      <span
                        id="product-error-price"
                        className="block text-xs text-red-700"
                      >
                        {fieldErrors.price}
                      </span>
                    )}
                  </label>

                  <label className="space-y-2 text-sm font-medium">
                    Sale Price (BDT)
                    <input
                      className={inputClass}
                      type="number"
                      min="0"
                      step="0.01"
                      aria-invalid={!!fieldErrors.salePrice}
                      aria-describedby={
                        fieldErrors.salePrice
                          ? "product-error-salePrice"
                          : undefined
                      }
                      value={form.salePrice}
                      onChange={(e) =>
                        setForm({ ...form, salePrice: e.target.value })
                      }
                    />
                    {fieldErrors.salePrice && (
                      <span
                        id="product-error-salePrice"
                        className="block text-xs text-red-700"
                      >
                        {fieldErrors.salePrice}
                      </span>
                    )}
                  </label>

                  {form.price &&
                    form.salePrice &&
                    Number(form.price) > Number(form.salePrice) && (
                      <p className="text-sm font-medium text-green-700 md:col-span-2">
                        Discount:{" "}
                        {Math.round(
                          (1 - Number(form.salePrice) / Number(form.price)) *
                            100,
                        )}
                        %
                      </p>
                    )}
                  <ProductFields
                    tab="pricing"
                    only={["costPrice"]}
                    value={extra}
                    onChange={setExtra}
                    regularPrice={form.price}
                  />
                  <details className="md:col-span-2">
                    <summary>Advanced pricing &amp; tax</summary>
                    <div className="product-editor-fields">
                      <ProductFields
                        tab="pricing"
                        exclude={["costPrice"]}
                        value={extra}
                        onChange={setExtra}
                        regularPrice={form.price}
                      />
                    </div>
                  </details>
                </ProductEditorSection>
                <ProductEditorSection
                  title="Inventory"
                  description="Every product needs a unique SKU. Opening stock applies to new simple products."
                >
                  <div className="space-y-2">
                    <label
                      htmlFor="product-sku-input"
                      className="block text-sm font-medium"
                    >
                      SKU
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="product-sku-input"
                        className={inputClass}
                        required
                        placeholder="e.g. DS-1A2B3C4D"
                        aria-invalid={!!fieldErrors.sku}
                        aria-describedby={
                          fieldErrors.sku ? "product-error-sku" : undefined
                        }
                        value={form.sku}
                        onChange={(e) => {
                          setSkuTouched(true);
                          setForm({ ...form, sku: e.target.value });
                        }}
                      />
                      {!editingId && (
                        <button
                          type="button"
                          onClick={() => {
                            setSkuTouched(true);
                            setForm({
                              ...form,
                              sku:
                                "DS-" +
                                crypto.randomUUID().slice(0, 8).toUpperCase(),
                            });
                          }}
                          className="shrink-0 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"
                        >
                          Auto
                        </button>
                      )}
                    </div>
                    {fieldErrors.sku && (
                      <span
                        id="product-error-sku"
                        className="block text-xs text-red-700 dark:text-red-400"
                      >
                        {fieldErrors.sku}
                      </span>
                    )}
                  </div>
                  {extra.trackInventory && extra.type === "SIMPLE" && (
                    <label className="space-y-2 text-sm font-medium">
                      Stock Quantity
                      <div className="flex items-center gap-2">
                        <input
                          className={inputClass}
                          type="number"
                          min="0"
                          step="1"
                          required
                          disabled={!!editingId}
                          aria-invalid={!!fieldErrors.stock}
                          aria-describedby={
                            fieldErrors.stock
                              ? "product-error-stock"
                              : undefined
                          }
                          value={
                            editingId
                              ? String(simpleInventory?.quantity ?? form.stock)
                              : form.stock
                          }
                          onChange={(e) =>
                            setForm({ ...form, stock: e.target.value })
                          }
                        />
                        {editingId && (
                          <button
                            type="button"
                            onClick={() => {
                              const current = editedProductForStock();
                              if (current) openStockModal(current, "IN");
                            }}
                            className="shrink-0 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-indigo-600 hover:bg-slate-50 dark:border-white/10 dark:text-indigo-400 dark:hover:bg-white/5"
                          >
                            Adjust Stock
                          </button>
                        )}
                      </div>
                      <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">
                        {editingId
                          ? "Click Adjust Stock to increase or decrease stock with a movement log."
                          : "Creates an opening inventory movement when saved."}
                      </span>
                      {fieldErrors.stock && (
                        <span
                          id="product-error-stock"
                          className="block text-xs text-red-700 dark:text-red-400"
                        >
                          {fieldErrors.stock}
                        </span>
                      )}
                    </label>
                  )}
                  <div className="md:col-span-2">
                    <ProductFields
                      tab="inventory"
                      only={["trackInventory"]}
                      value={extra}
                      onChange={setExtra}
                      regularPrice={form.price}
                    />
                  </div>
                  <details className="md:col-span-2">
                    <summary>Barcode &amp; backorder policy</summary>
                    <div className="product-editor-fields">
                      <ProductFields
                        tab="general"
                        only={["barcode"]}
                        value={extra}
                        onChange={setExtra}
                        regularPrice={form.price}
                      />
                      <ProductFields
                        tab="inventory"
                        exclude={["trackInventory"]}
                        value={extra}
                        onChange={setExtra}
                        regularPrice={form.price}
                      />
                    </div>
                  </details>
                  {editingId && extra.trackInventory && (
                    <p className="text-sm text-slate-500 dark:text-slate-400 md:col-span-2">
                      Low stock alert:{" "}
                      {initialProduct?.inventory?.lowStockAt ?? 5} units. Use
                      IN/OUT actions to retain stock history.
                    </p>
                  )}
                </ProductEditorSection>
                <ProductEditorSection
                  title="Product variants"
                  description="Simple products need no variants. Variable products support their own SKU, price and stock."
                >
                  <ProductFields
                    tab="general"
                    only={["type"]}
                    value={extra}
                    onChange={setExtra}
                    regularPrice={form.price}
                  />
                  {extra.type === "VARIABLE" && (
                    <>
                      <ProductOptionsEditor
                        value={extra.options}
                        onChange={(options) => setExtra({ ...extra, options })}
                      />
                      <div className="md:col-span-2 space-y-5">
                        {!editingId ? (
                          <div className="rounded-xl border border-dashed border-indigo-200 bg-indigo-50 p-5 text-sm text-indigo-800 dark:border-indigo-500/30 dark:bg-indigo-950/40 dark:text-indigo-200">
                            Complete the required fields above and click{" "}
                            <strong>Save Draft</strong> or{" "}
                            <strong>Publish Product</strong> — you’ll go
                            straight to adding variants.
                          </div>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <h3 className="font-semibold">
                                Variants ({variants.length})
                              </h3>
                              <div className="flex gap-3">
                                <button
                                  type="button"
                                  onClick={() => void loadVariants(editingId)}
                                  className="text-sm text-indigo-600"
                                >
                                  Refresh
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openVariantModal()}
                                  className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                                >
                                  <Plus size={15} /> Add Variant
                                </button>
                              </div>
                            </div>
                            {variantError && (
                              <div
                                role="alert"
                                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 dark:border-red-500/30 dark:bg-red-950/50 dark:text-red-300"
                              >
                                {variantError}
                              </div>
                            )}
                            <div className="flex flex-wrap gap-3">
                              <input
                                aria-label="Search variants"
                                className={inputClass + " max-w-xs"}
                                placeholder="Search variant name or SKU"
                                value={variantSearch}
                                onChange={(e) =>
                                  setVariantSearch(e.target.value)
                                }
                              />
                              <button
                                type="button"
                                disabled={
                                  variantBusy || extra.type !== "VARIABLE"
                                }
                                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:hover:bg-white/5"
                                onClick={() => void generateVariants()}
                              >
                                Generate combinations
                              </button>
                              <input
                                aria-label="Bulk variant price"
                                className={inputClass + " max-w-40"}
                                type="number"
                                min="0"
                                step=".01"
                                placeholder="New price"
                                value={variantPrice}
                                onChange={(e) =>
                                  setVariantPrice(e.target.value)
                                }
                              />
                              <button
                                type="button"
                                disabled={
                                  variantBusy ||
                                  !variantPrice ||
                                  !variants.length
                                }
                                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:hover:bg-white/5"
                                onClick={() => void bulkVariantPrice()}
                              >
                                Price all variants
                              </button>
                            </div>

                            {variantLoading ? (
                              <p className="text-sm text-slate-500">
                                Loading variants...
                              </p>
                            ) : variants.length === 0 ? (
                              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-sm text-slate-500">
                                No variants yet. Click “Add Variant” to create a
                                size/color combination.
                              </div>
                            ) : (
                              <div className="overflow-x-auto rounded-xl border border-slate-200">
                                <table className="w-full min-w-[720px] text-left text-sm">
                                  <thead className="bg-slate-50 text-slate-500">
                                    <tr>
                                      <th className="p-3">Variant</th>
                                      <th className="p-3">SKU</th>
                                      <th className="p-3">Attributes</th>
                                      <th className="p-3">Price</th>
                                      <th className="p-3">Stock</th>
                                      <th className="p-3">Status</th>
                                      <th className="p-3">Actions</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {variants
                                      .filter((variant) =>
                                        (variant.name + " " + variant.sku)
                                          .toLowerCase()
                                          .includes(
                                            variantSearch.toLowerCase(),
                                          ),
                                      )
                                      .map((variant) => (
                                        <tr
                                          key={variant.id}
                                          className="border-t"
                                        >
                                          <td className="p-3 font-semibold text-slate-900">
                                            {variant.name}
                                            {variant.isDefault && (
                                              <span className="ml-2 rounded bg-indigo-50 px-2 py-1 text-xs text-indigo-600">
                                                Default
                                              </span>
                                            )}
                                          </td>
                                          <td className="p-3 text-slate-500">
                                            {variant.sku}
                                          </td>
                                          <td className="p-3">
                                            <div className="flex flex-wrap gap-1">
                                              {Object.entries(
                                                variant.attributes ?? {},
                                              ).map(([key, value]) => (
                                                <span
                                                  key={key}
                                                  className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600"
                                                >
                                                  {key}: {value}
                                                </span>
                                              ))}
                                            </div>
                                          </td>
                                          <td className="p-3">
                                            {variant.salePrice ? (
                                              <>
                                                <span className="font-semibold">
                                                  ৳
                                                  {Number(
                                                    variant.salePrice,
                                                  ).toFixed(2)}
                                                </span>{" "}
                                                <span className="text-xs text-slate-400 line-through">
                                                  ৳
                                                  {Number(
                                                    variant.price,
                                                  ).toFixed(2)}
                                                </span>
                                              </>
                                            ) : (
                                              <span className="font-semibold">
                                                ৳
                                                {Number(variant.price).toFixed(
                                                  2,
                                                )}
                                              </span>
                                            )}
                                          </td>
                                          <td className="p-3">
                                            {variant.inventory ? (
                                              <>
                                                <div className="font-semibold">
                                                  {variant.inventory.quantity}
                                                </div>
                                                <div className="text-xs text-slate-500">
                                                  {variant.inventory.reserved}{" "}
                                                  reserved
                                                </div>
                                              </>
                                            ) : (
                                              <span className="text-slate-400">
                                                —
                                              </span>
                                            )}
                                          </td>
                                          <td className="p-3">
                                            <span
                                              className={
                                                variant.isActive
                                                  ? "text-green-700"
                                                  : "text-slate-500"
                                              }
                                            >
                                              {variant.isActive
                                                ? "ACTIVE"
                                                : "INACTIVE"}
                                            </span>
                                          </td>
                                          <td className="p-3">
                                            <div className="flex items-center gap-3">
                                              <button
                                                type="button"
                                                disabled={variantBusy}
                                                onClick={() => {
                                                  const current =
                                                    editedProductForStock();
                                                  if (current)
                                                    openStockModal(
                                                      current,
                                                      "IN",
                                                      variant,
                                                    );
                                                }}
                                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                                                aria-label={`Adjust stock for variant ${variant.name}`}
                                              >
                                                Adjust Stock
                                              </button>
                                              <button
                                                type="button"
                                                disabled={variantBusy}
                                                onClick={() =>
                                                  openVariantModal(variant)
                                                }
                                                className="text-indigo-600 disabled:opacity-50"
                                                aria-label={`Edit variant ${variant.name}`}
                                              >
                                                <Pencil size={16} />
                                              </button>
                                              <button
                                                type="button"
                                                disabled={variantBusy}
                                                onClick={() =>
                                                  void deleteVariant(variant)
                                                }
                                                className="text-red-600 disabled:opacity-50"
                                                aria-label={`Delete variant ${variant.name}`}
                                              >
                                                <Trash2 size={16} />
                                              </button>
                                            </div>
                                          </td>
                                        </tr>
                                      ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </>
                  )}
                </ProductEditorSection>
                <ProductEditorSection
                  title="Shipping"
                  description="Physical products can include weight, dimensions and shipping rules."
                >
                  <ProductFields
                    tab="shipping"
                    value={extra}
                    onChange={setExtra}
                    regularPrice={form.price}
                  />
                </ProductEditorSection>
                <ProductEditorSection
                  title="Advanced settings & activity"
                  description="Internal fields and additional search settings."
                  collapsed
                >
                  <ProductFields
                    tab="general"
                    only={["manufacturer", "internalNotes"]}
                    value={extra}
                    onChange={setExtra}
                    regularPrice={form.price}
                  />
                  <ProductFields
                    tab="seo"
                    value={extra}
                    onChange={setExtra}
                    regularPrice={form.price}
                  />
                  <div className="md:col-span-2">
                    {editingId ? (
                      <CatalogAudit entity="product" id={editingId} />
                    ) : (
                      <p className="text-sm text-slate-500">
                        Activity is available after the first save.
                      </p>
                    )}
                  </div>
                </ProductEditorSection>
              </div>
              <aside
                className="product-editor-sidebar"
                aria-label="Product settings"
              >
                <ProductEditorSection title="Product status" description="">
                  <ProductFields
                    tab="publishing"
                    exclude={editingId ? [] : ["status"]}
                    value={extra}
                    onChange={setExtra}
                    regularPrice={form.price}
                  />
                </ProductEditorSection>
                <ProductEditorSection title="Organization" description="">
                  {categories.length > 8 && (
                    <label className="text-sm font-medium">
                      Search categories
                      <input
                        className={inputClass}
                        type="search"
                        value={categorySearch}
                        onChange={(event) =>
                          setCategorySearch(event.target.value)
                        }
                        placeholder="Search by category name"
                      />
                    </label>
                  )}
                  <label className="space-y-2 text-sm font-medium">
                    Category
                    <select
                      className={inputClass}
                      required
                      aria-invalid={!!fieldErrors.categoryId}
                      aria-describedby={
                        fieldErrors.categoryId
                          ? "product-error-categoryId"
                          : undefined
                      }
                      value={form.categoryId}
                      onChange={(e) =>
                        setForm({ ...form, categoryId: e.target.value })
                      }
                    >
                      <option value="">Select category</option>
                      {categories
                        .filter(
                          (c) =>
                            (c.isActive || c.id === form.categoryId) &&
                            (!categorySearch ||
                              c.name
                                .toLowerCase()
                                .includes(categorySearch.toLowerCase()) ||
                              c.id === form.categoryId),
                        )
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                    {fieldErrors.categoryId && (
                      <span
                        id="product-error-categoryId"
                        className="block text-xs text-red-700 dark:text-red-400"
                      >
                        {fieldErrors.categoryId}
                      </span>
                    )}
                  </label>
                  <label className="space-y-2 text-sm font-medium">
                    Brand
                    <input
                      className={inputClass}
                      maxLength={150}
                      value={form.brand}
                      onChange={(e) =>
                        setForm({ ...form, brand: e.target.value })
                      }
                      placeholder="Optional brand"
                    />
                  </label>
                  <details>
                    <summary>Tags &amp; collections</summary>
                    <div className="product-editor-fields">
                      <ProductFields
                        tab="general"
                        only={["tags", "collections"]}
                        value={extra}
                        onChange={setExtra}
                        regularPrice={form.price}
                      />
                    </div>
                  </details>
                </ProductEditorSection>
                <ProductEditorSection
                  title="Search engine listing"
                  description="Preview uses product name and short description until custom SEO text is entered."
                  collapsed
                >
                  <label className="space-y-2 text-sm font-medium">
                    Slug
                    <input
                      className={inputClass}
                      required
                      pattern="[a-z0-9]+(-[a-z0-9]+)*"
                      aria-invalid={!!fieldErrors.slug}
                      aria-describedby={
                        fieldErrors.slug ? "product-error-slug" : undefined
                      }
                      value={form.slug}
                      onChange={(e) =>
                        setForm({ ...form, slug: e.target.value })
                      }
                    />
                    {fieldErrors.slug && (
                      <span
                        id="product-error-slug"
                        className="block text-xs text-red-700"
                      >
                        {fieldErrors.slug}
                      </span>
                    )}
                  </label>
                  <label className="space-y-2 text-sm font-medium md:col-span-2">
                    Meta Title
                    <input
                      className={inputClass}
                      maxLength={200}
                      value={form.metaTitle}
                      onChange={(e) =>
                        setForm({ ...form, metaTitle: e.target.value })
                      }
                      placeholder={form.name || "Search result title"}
                    />
                    <span className="block text-xs text-slate-400">
                      {form.metaTitle.length}/200 characters
                    </span>
                  </label>

                  <label className="space-y-2 text-sm font-medium md:col-span-2">
                    Meta Description
                    <textarea
                      className={inputClass}
                      rows={4}
                      maxLength={500}
                      value={form.metaDescription}
                      onChange={(e) =>
                        setForm({ ...form, metaDescription: e.target.value })
                      }
                      placeholder="Short search result description"
                    />
                    <span className="block text-xs text-slate-400">
                      {form.metaDescription.length}/500 characters
                    </span>
                  </label>

                  <div className="md:col-span-2 rounded-xl border border-slate-200 p-4">
                    <p className="text-xs uppercase tracking-wide text-slate-400">
                      Search preview
                    </p>
                    <p className="mt-2 text-lg font-medium text-blue-700">
                      {form.metaTitle || form.name || "Product title"}
                    </p>
                    <p className="text-sm text-green-700">
                      /product/{form.slug || "product-slug"}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      {form.metaDescription ||
                        form.shortDescription ||
                        "Product description"}
                    </p>
                  </div>
                </ProductEditorSection>
              </aside>
            </div>
            <div className="product-editor-actions">
              <span className="text-sm text-slate-500 dark:text-slate-400">
                {saving
                  ? "Saving product and images…"
                  : "Changes are saved when you choose an action."}
              </span>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-[#151B2B] dark:text-slate-200 dark:hover:bg-white/10"
                  onClick={async () => {
                    if (
                      (pendingImages.length === 0 &&
                        JSON.stringify({ form, extra }) === baseline) ||
                      (await confirm("Discard unsaved product changes?"))
                    )
                      resetForm();
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  name="intent"
                  value="DRAFT"
                  disabled={saving}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-[#151B2B] dark:text-slate-200 dark:hover:bg-white/10"
                >
                  Save Draft
                </button>
                <button
                  type="submit"
                  name="intent"
                  value={extra.status === "DRAFT" ? "ACTIVE" : extra.status}
                  disabled={saving}
                  className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {saving
                    ? "Saving…"
                    : extra.status === "DRAFT"
                      ? "Publish Product"
                      : "Update Product"}
                </button>
              </div>
            </div>
          </fieldset>
        </form>
      )}
      {!createMode && error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-500/30 dark:bg-red-950/50 dark:text-red-300"
        >
          {error}
        </div>
      )}
      {!createMode && (
        <ProductList
          revision={revision}
          categories={categories}
          onEdit={(product) => router.push("/products/" + product.id + "/edit")}
          onStock={(product, type) => openStockModal(product, type)}
          onHistory={(product) => void showStockHistory(product)}
          onDelete={(product) => void deleteProduct(product)}
        />
      )}

      {variantModal && (
        <Modal
          title={editingVariantId ? "Edit variant" : "Add variant"}
          busy={variantBusy}
          onClose={closeVariantModal}
        >
          <form
            onSubmit={saveVariant}
            noValidate
            aria-label="Variant editor"
            className="space-y-5"
          >
            {variantInlineError && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-500/30 dark:bg-red-950/50 dark:text-red-300"
              >
                {variantInlineError}
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-2 text-sm font-medium">
                Variant Name
                <input
                  className={inputClass}
                  value={variantForm.name}
                  placeholder="e.g. Black / M"
                  onChange={(e) =>
                    setVariantForm({ ...variantForm, name: e.target.value })
                  }
                />
              </label>
              <label className="block space-y-2 text-sm font-medium">
                SKU
                <input
                  className={inputClass}
                  value={variantForm.sku}
                  onChange={(e) =>
                    setVariantForm({ ...variantForm, sku: e.target.value })
                  }
                />
              </label>
              <label className="block space-y-2 text-sm font-medium">
                Price (BDT)
                <input
                  className={inputClass}
                  type="number"
                  min="0"
                  step="0.01"
                  value={variantForm.price}
                  onChange={(e) =>
                    setVariantForm({ ...variantForm, price: e.target.value })
                  }
                />
              </label>
              <label className="block space-y-2 text-sm font-medium">
                Sale Price (BDT)
                <input
                  className={inputClass}
                  type="number"
                  min="0"
                  step="0.01"
                  value={variantForm.salePrice}
                  onChange={(e) =>
                    setVariantForm({
                      ...variantForm,
                      salePrice: e.target.value,
                    })
                  }
                />
              </label>
              <label className="block space-y-2 text-sm font-medium">
                {editingVariantId ? "Stock Quantity" : "Opening Stock"}
                <input
                  className={inputClass}
                  type="number"
                  min={editingVariantId ? (editingVariantStock?.reserved ?? 0) : 0}
                  step="1"
                  required
                  value={variantForm.stock}
                  onChange={(e) =>
                    setVariantForm({ ...variantForm, stock: e.target.value })
                  }
                />
                {editingVariantId && editingVariantStock && (
                  <span className="block text-xs font-normal text-slate-400">
                    Current: {editingVariantStock.quantity} · Reserved:{" "}
                    {editingVariantStock.reserved}
                  </span>
                )}
              </label>
            </div>
            <label className="block space-y-2 text-sm font-medium">
              Attributes (JSON)
              <textarea
                className={`${inputClass} font-mono`}
                rows={5}
                value={variantForm.attributes}
                onChange={(e) =>
                  setVariantForm({ ...variantForm, attributes: e.target.value })
                }
              />
              <span className="block text-xs text-slate-400">
                {'Example: {"size":"M","color":"Black"}'}
              </span>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  "barcode",
                  "costPrice",
                  "weight",
                  "length",
                  "width",
                  "height",
                ] as const
              ).map((key) => (
                <label key={key} className="space-y-2 text-sm font-medium">
                  {key === "costPrice"
                    ? "Cost price"
                    : key[0].toUpperCase() + key.slice(1)}
                  <input
                    className={inputClass}
                    type={key === "barcode" ? "text" : "number"}
                    min="0"
                    step={key === "costPrice" ? ".01" : ".001"}
                    value={variantForm[key]}
                    onChange={(e) =>
                      setVariantForm({ ...variantForm, [key]: e.target.value })
                    }
                  />
                </label>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="flex items-center gap-2.5 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={variantForm.isDefault}
                  onChange={(e) =>
                    setVariantForm({
                      ...variantForm,
                      isDefault: e.target.checked,
                    })
                  }
                />
                Default variant
              </label>
              <label className="flex items-center gap-2.5 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={variantForm.isActive}
                  onChange={(e) =>
                    setVariantForm({
                      ...variantForm,
                      isActive: e.target.checked,
                    })
                  }
                />
                Active Variant
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-white/[0.07]">
              <button
                type="button"
                disabled={variantBusy}
                onClick={closeVariantModal}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={variantBusy}
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {variantBusy
                  ? "Saving..."
                  : editingVariantId
                    ? "Update Variant"
                    : "Create Variant"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {stockAction && (
        <Modal
          title="Stock adjustment"
          busy={stockSaving}
          onClose={() => {
            setStockInlineError("");
            setStockAction(null);
          }}
        >
          <form
            onSubmit={submitStockAdjustment}
            aria-label="Stock adjustment"
            className="space-y-4"
          >
            {stockInlineError && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-500/30 dark:bg-red-950/50 dark:text-red-300"
              >
                {stockInlineError}
              </p>
            )}
            <div>
              <p className="text-base font-semibold">
                Stock {stockAction.type} · {stockAction.product.name}
                {stockAction.variant ? ` (${stockAction.variant.name})` : ""}
              </p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Available:{" "}
                {stockAction.variant
                  ? Math.max(
                      0,
                      (stockAction.variant.inventory?.quantity ?? 0) -
                        (stockAction.variant.inventory?.reserved ?? 0),
                    )
                  : stockAction.product.availableStock}{" "}
                · Reserved:{" "}
                {stockAction.variant
                  ? (stockAction.variant.inventory?.reserved ?? 0)
                  : (stockAction.product.inventory?.reserved ?? 0)}
              </p>
            </div>
            <label className="block space-y-2 text-sm font-medium">
              Adjustment Type
              <select
                className={inputClass}
                value={stockAction.type}
                onChange={(e) =>
                  setStockAction({
                    ...stockAction,
                    type: e.target.value as "IN" | "OUT",
                  })
                }
              >
                <option value="IN">Stock In (+ Add)</option>
                <option value="OUT">Stock Out (- Remove)</option>
              </select>
            </label>
            <label className="block space-y-2 text-sm font-medium">
              Quantity
              <input
                type="number"
                min="1"
                step="1"
                required
                className={inputClass}
                value={stockQuantity}
                onChange={(e) => setStockQuantity(e.target.value)}
              />
            </label>
            <label className="block space-y-2 text-sm font-medium">
              Reference
              <input
                className={inputClass}
                maxLength={100}
                value={stockReference}
                onChange={(event) => setStockReference(event.target.value)}
              />
            </label>
            <label className="block space-y-2 text-sm font-medium">
              Reason (optional)
              <textarea
                className={inputClass}
                maxLength={500}
                rows={3}
                value={stockReason}
                onChange={(e) => setStockReason(e.target.value)}
              />
            </label>
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-white/[0.07]">
              <button
                type="button"
                disabled={stockSaving}
                onClick={() => {
                  setStockInlineError("");
                  setStockAction(null);
                }}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={stockSaving}
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {stockSaving
                  ? "Saving..."
                  : `Confirm Stock ${stockAction.type}`}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {historyProduct && (
        <Modal
          title={`Stock History · ${historyProduct.name}`}
          onClose={() => setHistoryProduct(null)}
        >
          <section aria-label="Stock movement history">
            <div className="max-h-[65vh] overflow-auto">
              {historyLoading ? (
                <p className="p-4">Loading history...</p>
              ) : movements.length === 0 ? (
                <p className="p-4 text-slate-500 dark:text-slate-400">
                  No movements found.
                </p>
              ) : (
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead className="bg-slate-50 dark:bg-[#151B2B]">
                    <tr>
                      <th className="p-3">Date</th>
                      <th className="p-3">Type</th>
                      <th className="p-3">Qty</th>
                      <th className="p-3">Before → After</th>
                      <th className="p-3">Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movements.map((movement) => (
                      <tr
                        key={movement.id}
                        className="border-t border-slate-100 dark:border-white/[0.07]"
                      >
                        <td className="p-3">
                          {new Date(movement.createdAt).toLocaleString()}
                        </td>
                        <td className="p-3">{movement.type}</td>
                        <td className="p-3">{movement.quantity}</td>
                        <td className="p-3">
                          {movement.beforeQty} → {movement.afterQty}
                        </td>
                        <td className="p-3">{movement.reason || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </Modal>
      )}
    </div>
  );
}
