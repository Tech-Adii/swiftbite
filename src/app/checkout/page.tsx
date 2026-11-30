import { Suspense } from "react";
import { CheckoutView } from "@/components/customer/CheckoutView";

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl p-8 text-center text-sm text-slate-500">
          Loading checkout...
        </div>
      }
    >
      <CheckoutView />
    </Suspense>
  );
}
