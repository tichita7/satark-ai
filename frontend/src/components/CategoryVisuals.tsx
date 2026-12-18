import type { ReactNode } from "react";
import {
  AccountBalanceIcon,
  GavelIcon,
  LocalShippingIcon,
  PersonAlertIcon,
  QrCodeScannerIcon,
  WorkOutlineIcon,
} from "@/components/Icons";
import type { CategoryColorVariant } from "@/types/analysis";

const CATEGORY_CLASS_MAP: Record<CategoryColorVariant, string> = {
  purple: "bg-cat-purple-bg text-cat-purple-fg",
  teal: "bg-cat-teal-bg text-cat-teal-fg",
  blue: "bg-cat-blue-bg text-cat-blue-fg",
  orange: "bg-cat-orange-bg text-cat-orange-fg",
  pink: "bg-cat-pink-bg text-cat-pink-fg",
  indigo: "bg-cat-indigo-bg text-cat-indigo-fg",
};

export function CategoryBadge({
  variant,
  children,
}: {
  variant: CategoryColorVariant;
  children: ReactNode;
}) {
  return (
    <span
      className={`font-label text-label-sm px-2 py-1 rounded-full self-start ${CATEGORY_CLASS_MAP[variant]}`}
    >
      {children}
    </span>
  );
}

export function CategoryIconTile({
  variant,
  icon,
}: {
  variant: CategoryColorVariant;
  icon:
    | "gavel"
    | "qr_code_scanner"
    | "account_balance"
    | "work_outline"
    | "person_alert"
    | "local_shipping";
}) {
  const iconClass = "w-5 h-5 md:w-6 md:h-6";
  return (
    <div
      className={`w-9 h-9 md:w-11 md:h-11 rounded-md flex items-center justify-center ${CATEGORY_CLASS_MAP[variant]}`}
    >
      {icon === "gavel" && <GavelIcon className={iconClass} />}
      {icon === "qr_code_scanner" && <QrCodeScannerIcon className={iconClass} />}
      {icon === "account_balance" && <AccountBalanceIcon className={iconClass} />}
      {icon === "work_outline" && <WorkOutlineIcon className={iconClass} />}
      {icon === "person_alert" && <PersonAlertIcon className={iconClass} />}
      {icon === "local_shipping" && <LocalShippingIcon className={iconClass} />}
    </div>
  );
}
