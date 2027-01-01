import { createContext, useContext, useState, type ReactNode } from "react";

export type Lang = "en" | "am";

const DICTIONARY: Record<Lang, Record<string, string>> = {
  en: {
    appTitle: "EDU Inventory & Procurement",
    overview: "Overview",
    catalogue: "Catalogue",
    assets: "Assets & QR Codes",
    maintenance: "Service & Garage",
    requests: "Requests",
    distribution: "Distribution & EFY",
    procurement: "Procurement",
    incomingDeliveries: "Incoming Deliveries",
    purchaseApprovals: "Purchase Approvals",
    finance: "Finance & Budgets",
    supplierPortal: "Supplier Portal",
    ledger: "Stock Ledger",
    users: "Users",
    org: "Colleges & Depts",
    audit: "Audit Log",
    activity: "Unit Activity",
    backups: "Backup & Restore",
    profile: "My Profile",
    signOut: "Sign Out",
    searchPlaceholder: "Search requests...",
    notifications: "Notifications",
    clearAll: "Clear All Notifications",
    noNotifs: "No unseen notifications.",
    createUser: "Create User",
    newRequest: "New Request",
    save: "Save",
    cancel: "Cancel",
    print: "Print Official Voucher",
  },
  am: {
    appTitle: "የኢመዩ ንብረት እና ግዥ ስርዓት",
    overview: "አጠቃላይ እይታ",
    catalogue: "የእቃ ዝርዝር",
    assets: "ንብረቶች እና QR ኮድ",
    maintenance: "ጥገና እና ጋራዥ",
    requests: "ጥያቄዎች",
    distribution: "ክፍፍል እና በጀት (EFY)",
    procurement: "ግዥ ክፍል",
    incomingDeliveries: "የሚመጡ እቃዎች",
    purchaseApprovals: "የግዥ ፍቃዶች",
    finance: "ፋይናንስ እና በጀት",
    supplierPortal: "የአቅራቢ ፖርታል",
    ledger: "የእቃ መዝገብ",
    users: "ተጠቃሚዎች",
    org: "ኮሌጆች እና ክፍሎች",
    audit: "የኦዲት መዝገብ",
    activity: "የክፍል እንቅስቃሴ",
    backups: "ባክአፕ እና መመለስ",
    profile: "የእኔ መገለጫ",
    signOut: "ውጣ",
    searchPlaceholder: "ጥያቄዎችን ፈልግ...",
    notifications: "ማሳወቂያዎች",
    clearAll: "ሁሉንም አጽዳ",
    noNotifs: "ያልታዩ ማሳወቂያዎች የሉም።",
    createUser: "ተጠቃሚ ፍጠር",
    newRequest: "አዲስ ጥያቄ",
    save: "አስቀምጥ",
    cancel: "ሰርዝ",
    print: "ኦፊሴላዊ ደረሰኝ አትም",
  },
};

interface I18nContextValue {
  lang: Lang;
  toggleLang: () => void;
  t: (key: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => {
    const saved = localStorage.getItem("edu_lang");
    return saved === "am" ? "am" : "en";
  });

  const toggleLang = () => {
    setLang((prev) => {
      const next = prev === "en" ? "am" : "en";
      localStorage.setItem("edu_lang", next);
      return next;
    });
  };

  const t = (key: string) => DICTIONARY[lang][key] ?? DICTIONARY.en[key] ?? key;

  return (
    <I18nContext.Provider value={{ lang, toggleLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}