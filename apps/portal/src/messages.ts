// UI strings for the P0-05 spike page. The type forces every key to exist in English and Arabic.
// P1-14 replaces this with the shared i18n messages from P1-03.
import type { Locale } from "@alahillah/i18n";

export type Messages = {
  documentTitle: string;
  appName: string;
  switchLanguage: string;
  signOut: string;
  configMissing: string;
  loading: string;
  // Sign in
  signInTitle: string;
  signInIntro: string;
  emailLabel: string;
  sendCode: string;
  codeSentTo: string;
  codeLabel: string;
  codeHint: string;
  verifyCode: string;
  resendCode: string;
  /** `amount` is already formatted with its unit (formatNumber, style "unit"). */
  resendIn: (amount: string) => string;
  useAnotherEmail: string;
  errorCodeInvalid: string;
  errorTooManyRequests: string;
  errorSendFailed: string;
  errorVerifyFailed: string;
  errorLinkInvalid: string;
  errorLinkOtherEmail: string;
  errorNetwork: string;
  // Services
  noCompany: string;
  servicesTitle: string;
  noServices: string;
  nameEnglish: string;
  nameArabic: string;
  /** Accessible name of one service's form. */
  serviceForm: (name: string) => string;
  save: string;
  saving: string;
  saved: string;
  saveFailed: string;
  nameRequired: string;
  arabicMissing: string;
  englishMissing: string;
  // Website status
  statusUpdated: (when: string) => string;
  statusPending: string;
  statusUpdating: string;
  statusFailed: string;
  statusFailedRetry: string;
  statusUnpublished: string;
  statusUnknown: string;
};

export const MESSAGES: Record<Locale, Messages> = {
  en: {
    documentTitle: "My Business · Al Ahillah",
    appName: "My Business",
    switchLanguage: "العربية",
    signOut: "Sign out",
    configMissing: "The portal is not configured. Set the Supabase URL and publishable key.",
    loading: "Loading…",
    signInTitle: "Sign in",
    signInIntro: "We'll email you a one-time code.",
    emailLabel: "Email",
    sendCode: "Send code",
    codeSentTo: "If this email has an account, we sent a code to it:",
    codeLabel: "Code or sign-in link from the email",
    codeHint:
      "If the email has a link instead of a code, copy the link and paste it here: on a phone, long-press the link and choose the option to copy it; on a computer, right-click it and copy the link address. Do not open the link.",
    verifyCode: "Sign in",
    resendCode: "Send a new code",
    resendIn: (amount) => `Send a new code in ${amount}`,
    useAnotherEmail: "Use another email",
    errorCodeInvalid:
      "This code or link is wrong or has expired (a link works only once). Check it, or send a new code.",
    errorTooManyRequests: "Too many attempts. Please wait a minute and try again.",
    errorSendFailed: "We couldn't send a code to this email.",
    errorVerifyFailed: "We couldn't check this code or link. Please try again.",
    errorLinkInvalid:
      "This is not the sign-in link from our email. Copy the whole link from the email and paste it here.",
    errorLinkOtherEmail:
      "This sign-in link was sent to a different email address. Use the link sent to the email above.",
    errorNetwork: "Something went wrong. Check your connection and try again.",
    noCompany: "Your account is not linked to a business yet. Please contact us.",
    servicesTitle: "Services",
    noServices: "No services yet.",
    nameEnglish: "Name in English",
    nameArabic: "Name in Arabic",
    serviceForm: (name) => `Service: ${name}`,
    save: "Save",
    saving: "Saving…",
    saved: "Saved",
    saveFailed: "Not saved. Please try again.",
    nameRequired: "Enter a name in at least one language.",
    arabicMissing: "No Arabic name: this service is hidden on the Arabic website.",
    englishMissing: "No English name: this service is hidden on the English website.",
    statusUpdated: (when) => `Your website is up to date (updated ${when}).`,
    statusPending: "Changes saved. Your website updates about 2 minutes after your last change.",
    statusUpdating: "Updating your website…",
    statusFailed:
      "The last website update failed. Your changes are saved, and the website still shows the previous version.",
    statusFailedRetry: "We'll try again about 2 minutes after your last change.",
    statusUnpublished: "Your website is not published yet.",
    statusUnknown: "Website status is not available.",
  },
  ar: {
    documentTitle: "أعمالي · الأهلّة",
    appName: "أعمالي",
    switchLanguage: "English",
    signOut: "تسجيل الخروج",
    configMissing: "لم يتم إعداد البوابة. أضف عنوان Supabase والمفتاح العام.",
    loading: "جارٍ التحميل…",
    signInTitle: "تسجيل الدخول",
    signInIntro: "سنرسل إليك رمزًا لمرة واحدة عبر البريد الإلكتروني.",
    emailLabel: "البريد الإلكتروني",
    sendCode: "أرسل الرمز",
    codeSentTo: "إذا كان لهذا البريد حساب، فقد أرسلنا إليه رمزًا:",
    codeLabel: "الرمز أو رابط تسجيل الدخول من البريد الإلكتروني",
    codeHint:
      "إذا وصلك رابط بدلًا من الرمز، فانسخ الرابط والصقه هنا: على الهاتف اضغط على الرابط مطولًا واختر خيار نسخ الرابط، وعلى الحاسوب انقر عليه بزر الفأرة الأيمن واختر نسخ عنوان الرابط. لا تفتح الرابط.",
    verifyCode: "تسجيل الدخول",
    resendCode: "أرسل رمزًا جديدًا",
    resendIn: (amount) => `يمكنك طلب رمز جديد بعد ${amount}`,
    useAnotherEmail: "استخدم بريدًا آخر",
    errorCodeInvalid:
      "الرمز أو الرابط غير صحيح أو انتهت صلاحيته (يعمل الرابط مرة واحدة فقط). تحقّق منه أو اطلب رمزًا جديدًا.",
    errorTooManyRequests: "محاولات كثيرة جدًا. يُرجى الانتظار دقيقة ثم المحاولة مجددًا.",
    errorSendFailed: "تعذّر إرسال رمز إلى هذا البريد.",
    errorVerifyFailed: "تعذّر التحقق من الرمز أو الرابط. حاول مجددًا.",
    errorLinkInvalid:
      "هذا ليس رابط تسجيل الدخول من رسالتنا. انسخ الرابط كاملًا من الرسالة والصقه هنا.",
    errorLinkOtherEmail:
      "أُرسل رابط تسجيل الدخول هذا إلى بريد إلكتروني آخر. استخدم الرابط المرسل إلى البريد أعلاه.",
    errorNetwork: "حدث خطأ. تحقّق من اتصالك وحاول مجددًا.",
    noCompany: "حسابك غير مرتبط بنشاط تجاري بعد. يُرجى التواصل معنا.",
    servicesTitle: "الخدمات",
    noServices: "لا توجد خدمات بعد.",
    nameEnglish: "الاسم بالإنجليزية",
    nameArabic: "الاسم بالعربية",
    serviceForm: (name) => `الخدمة: ${name}`,
    save: "حفظ",
    saving: "جارٍ الحفظ…",
    saved: "تم الحفظ",
    saveFailed: "تعذّر الحفظ. حاول مجددًا.",
    nameRequired: "أدخل الاسم بلغة واحدة على الأقل.",
    arabicMissing: "لا يوجد اسم بالعربية: هذه الخدمة مخفية في الموقع العربي.",
    englishMissing: "لا يوجد اسم بالإنجليزية: هذه الخدمة مخفية في الموقع الإنجليزي.",
    statusUpdated: (when) => `موقعك محدَّث (آخر تحديث ${when}).`,
    statusPending: "تم حفظ التغييرات. يتحدّث موقعك بعد دقيقتين تقريبًا من آخر تغيير.",
    statusUpdating: "جارٍ تحديث موقعك…",
    statusFailed: "فشل آخر تحديث للموقع. تغييراتك محفوظة، وما زال الموقع يعرض النسخة السابقة.",
    statusFailedRetry: "سنحاول مجددًا بعد دقيقتين تقريبًا من آخر تغيير.",
    statusUnpublished: "موقعك غير منشور بعد.",
    statusUnknown: "حالة الموقع غير متاحة.",
  },
};
