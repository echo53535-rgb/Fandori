import { Suspense } from "react";
import { ProductWorkspace } from "@/features/product/product-workspace";
import "@/features/product/product.css";
export default function WorkspacePage() {
  return (
    <Suspense
      fallback={<main className="product-loading">正在打开 Fandori…</main>}
    >
      <ProductWorkspace />
    </Suspense>
  );
}
