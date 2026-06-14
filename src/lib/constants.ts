import type { AppRole } from "@/lib/supabase/types";

export const ROLE_LABELS_AR: Record<AppRole, string> = {
  super_admin: "مسؤول النظام",
  center_manager: "مدير مركز",
  center_user: "مستخدم مركز",
};

export const MONTHS_AR = [
  "كانون الثاني",
  "شباط",
  "آذار",
  "نيسان",
  "أيار",
  "حزيران",
  "تموز",
  "آب",
  "أيلول",
  "تشرين الأول",
  "تشرين الثاني",
  "كانون الأول",
] as const;

/** ترتيب الأعمدة من اليمين لليسار كما في الاستمارة الشهرية الرسمية */
export const DAILY_FIELDS = [
  { key: "reproductive_reviewers", label: "عدد المراجعين" },
  { key: "reproductive_vaccine", label: "اللقاح" },
  { key: "reproductive_pregnant_cases", label: "كزاز حوامل" },
  { key: "reproductive_elderly", label: "المسنين" },
  { key: "reproductive_emergency", label: "الإسعافية" },
  { key: "reproductive_cleaning", label: "التثقيف" },
  { key: "reproductive_companions", label: "المراهقين" },
  { key: "reproductive_internal", label: "الداخلية" },
  { key: "reproductive_children", label: "الأطفال" },
  { key: "reproductive_new_cases", label: "الجلدية" },
  { key: "reproductive_age_group", label: "السنية" },
  { key: "therapeutic_pregnancy_care", label: "رعاية حامل" },
  { key: "therapeutic_family_planning", label: "تنظيم أسرة" },
  { key: "therapeutic_breast_exam", label: "فحص ثدي" },
  { key: "therapeutic_energy", label: "لطاخة" },
  { key: "therapeutic_fetal_health", label: "صحة انجابية" },
  { key: "therapeutic_mother_care", label: "تغذية حامل" },
  { key: "therapeutic_children_visits", label: "عدد الأطفال المترصدين" },
  { key: "therapeutic_sam", label: "SAM" },
  { key: "therapeutic_mam", label: "MAM" },
  { key: "nutrition_imci", label: "IMCI" },
  { key: "nutrition_chemistry_lab", label: "مخبر لاشمانيا" },
  { key: "chronic_gap", label: "رأب فجوة" },
  { key: "chronic_psychological_support", label: "دعم نفسي" },
  { key: "chronic_thalassemia", label: "الليشمانيا" },
  { key: "chronic_tuberculosis", label: "السل" },
  { key: "chronic_brucellosis", label: "المالطية" },
  { key: "chronic_diabetes", label: "السكري" },
  { key: "chronic_hypertension", label: "الضغط" },
  { key: "nutrition_lab", label: "المخبر" },
] as const;

/** عناوين المجموعات في صف الترويسة العلوي للتصدير (يجب أن يساوي مجموع count طول DAILY_FIELDS) */
export const DAILY_EXPORT_GROUPS = [
  { title: "", count: 11 },
  { title: "النسائية", count: 6 },
  { title: "التغذية", count: 3 },
  { title: "", count: 1 },
  { title: "المخبر", count: 1 },
  { title: "النفسية", count: 2 },
  { title: "الامراض السارية", count: 4 },
  { title: "", count: 2 },
] as const;

export function getDailyFieldSections() {
  const sections: { title: string; fields: (typeof DAILY_FIELDS)[number][] }[] = [];
  let offset = 0;
  for (const group of DAILY_EXPORT_GROUPS) {
    const fields = DAILY_FIELDS.slice(offset, offset + group.count);
    sections.push({ title: group.title, fields: [...fields] });
    offset += group.count;
  }
  return sections;
}
