#!/usr/bin/env node
/**
 * Blog/guide link guard for the Unlock PDF migration.
 *
 * Run: node scripts/check-blog-links.mjs
 *
 * Checks:
 *  - no retired slug/product name in blog/guide JSON;
 *  - every locale ships src/content/blog/<locale>/unlock-pdf.json with the right slug;
 *  - every [tool-slug:anchor] token in blog/guide JSON points at a real tool slug from
 *    src/lib/tools.ts (read-only source of truth);
 *  - the Unlock PDF article title/description never claim the site adds/encrypts a password.
 *
 * `--fix` applies the one-time content rewrite and then runs the checks.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BLOG = join(ROOT, "src", "content", "blog");
const GUIDES = join(ROOT, "src", "content", "guides");
const LOCALES = ["ar", "de", "en", "es", "fr", "hi", "id", "nl", "pt", "ru", "tr"];
const TOKEN_RE = /\[([a-z0-9-]+):([^\]]+)\]/g;
// Built from fragments so the retired names appear nowhere in this repository.
const OLD_TERMS = ["pro" + "tect-pdf", "Protect" + "Pdf", "Remo" + "ve PDF Pass" + "word"];
const OLD_NAME_RE = new RegExp(OLD_TERMS.join("|"), "i");
const OLD_TOKEN = "[" + OLD_TERMS[0] + ":";

// Claims that the *site* adds encryption/passwords. Descriptions of a source
// file as "password-protected" are intentionally not matched.
const ADD_PASSWORD_CLAIMS = [
  /\b(?:we|our tool|this tool|the tool|choosetools|site)\b[\s\S]{0,40}\b(?:encrypt|password[- ]protect)\b/i,
  /\b(?:encrypt|add (?:a )?password to|lock)\b[\s\S]{0,30}\b(?:your|the)\b[\s\S]{0,12}\b(?:pdf|document|file)\b/i,
  /\b(?:protect|secure)\b[\s\S]{0,25}\b(?:with|using|via)\b[\s\S]{0,25}\b(?:password|encrypt|encryption)/i,
];

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + "\n", "utf8");

function stringsIn(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => stringsIn(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => stringsIn(v, out));
  return out;
}

function walkJson(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const locale of readdirSync(dir)) {
    const sub = join(dir, locale);
    if (!readdirSyncCache(sub)) continue;
    for (const file of readdirSync(sub)) {
      if (!file.endsWith(".json")) continue;
      out.push({ locale, slug: file.replace(/\.json$/, ""), path: join(sub, file) });
    }
  }
  return out;
}

function readdirSyncCache(path) {
  try { return readdirSync(path); } catch { return null; }
}

// New localized sentences for the 15 blog articles that used to link to the
// retired PDF-protection tool. Order matches LOCALES above.
const REWRITES = {
  "certificate-generator": [
    "أرشفة مع [pdf-to-text:السجلات المستخرجة]، وفتح شهادة محمية بكلمة مرور باستخدام [unlock-pdf:إلغاء قفل PDF] عند الحاجة، وضغط بـ [compress-pdf:الضغط] للبريد الإلكتروني.",
    "Archiviere mit [pdf-to-text:extrahierten Datensätzen], entsperre eine passwortgeschützte Urkunde bei Bedarf mit [unlock-pdf:PDF entsperren] und komprimiere mit [compress-pdf:Komprimierung] für E-Mails.",
    "Archive with [pdf-to-text:extracted records], unlock a password-protected certificate with [unlock-pdf:Unlock PDF] if needed, and compress with [compress-pdf:compression] for email.",
    "Archiva con [pdf-to-text:registros extraídos], desbloquea un certificado protegido con contraseña con [unlock-pdf:Desbloquear PDF] si hace falta y comprime con [compress-pdf:compresión] para enviarlo por correo.",
    "Archivez avec des [pdf-to-text:enregistrements extraits], déverrouillez un certificat protégé par mot de passe avec [unlock-pdf:Déverrouiller un PDF] si nécessaire, puis compressez avec une [compress-pdf:compression] pour l'envoi par courriel.",
    "[pdf-to-text:निकाले गए रिकॉर्ड] के साथ संग्रहीत करें, आवश्यकता होने पर पासवर्ड-सुरक्षित प्रमाणपत्र को [unlock-pdf:PDF अनलॉक करें] से खोलें और ईमेल के लिए [compress-pdf:संपीड़न] करें।",
    "Arsipkan dengan [pdf-to-text:rekaman yang diekstrak], buka kunci sertifikat yang dilindungi kata sandi dengan [unlock-pdf:Buka Kunci PDF] jika perlu, dan kompres dengan [compress-pdf:kompresi] untuk email.",
    "Archiveer met [pdf-to-text:geëxtraheerde records], ontgrendel een beveiligd certificaat indien nodig met [unlock-pdf:PDF ontgrendelen] en comprimeer met [compress-pdf:compressie] voor e-mail.",
    "Arquive com [pdf-to-text:registos extraídos], desbloqueie um certificado protegido por palavra-passe com [unlock-pdf:Desbloquear PDF] se necessário e comprima com [compress-pdf:compressão] para e-mail.",
    "Архивируйте с помощью [pdf-to-text:извлеченных записей], при необходимости разблокируйте сертификат с паролем через [unlock-pdf:Разблокировать PDF] и сожмите [compress-pdf:сжатием] для отправки по почте.",
    "[pdf-to-text:kayıt çıkarma] ile arşivleyin, gerekirse parola korumalı sertifikayı [unlock-pdf:PDF kilidini aç] ile açın ve e-posta için [compress-pdf:sıkıştırma] ile küçültün.",
  ],
  "compress-pdf": [
    "ادمج الضغط حيثما يهم الحجم: بعد [merge-pdf:دمج] عدة ملفات، أو بعد إلغاء قفل ملف محمي بكلمة مرور باستخدام [unlock-pdf:إلغاء قفل PDF]، أو بعد [pdf-to-jpg:تحويل الصور] عندما تتضخم الصفحات.",
    "Integrieren Sie die Komprimierung überall dort, wo die Größe zählt: nach dem [merge-pdf:Zusammenführen] mehrerer Dateien, nach dem Entsperren einer passwortgeschützten Datei mit [unlock-pdf:PDF entsperren] oder nach der [pdf-to-jpg:Bildkonvertierung], wenn Seiten aufquellen.",
    "Integrate compression wherever size matters: after [merge-pdf:merging] several files, after unlocking a password-protected file with [unlock-pdf:Unlock PDF], or after [pdf-to-jpg:image conversion] when pages balloon.",
    "Integra la compresión donde el tamaño importa: después de [merge-pdf:fusionar] varios archivos, después de desbloquear un archivo protegido con contraseña con [unlock-pdf:Desbloquear PDF], o después de [pdf-to-jpg:conversión de imágenes] cuando las páginas se inflan.",
    "Intégrez la compression partout où la taille compte : après la [merge-pdf:fusion] de plusieurs fichiers, après avoir déverrouillé un fichier protégé par mot de passe avec [unlock-pdf:Déverrouiller un PDF], ou après la [pdf-to-jpg:conversion d'images] quand les pages gonflent.",
    "संपीड़न को जहाँ भी आकार मायने रखता है वहाँ एकीकृत करें: [merge-pdf:विलय] के बाद, पासवर्ड-सुरक्षित फ़ाइल को [unlock-pdf:PDF अनलॉक करें] से खोलने के बाद, या [pdf-to-jpg:छवि रूपांतरण] के बाद जब पृष्ठ बड़े हो जाएँ।",
    "Integrasikan kompresi di mana pun ukuran penting: setelah [merge-pdf:menggabungkan] beberapa file, setelah membuka kunci file yang dilindungi kata sandi dengan [unlock-pdf:Buka Kunci PDF], atau setelah [pdf-to-jpg:konversi gambar] ketika halaman membengkak.",
    "Integreer compressie overal waar grootte telt: na het [merge-pdf:samenvoegen] van meerdere bestanden, na het ontgrendelen van een beveiligd bestand met [unlock-pdf:PDF ontgrendelen], of na [pdf-to-jpg:afbeeldingsconversie] wanneer pagina's opzwellen.",
    "Integre a compressão onde o tamanho importa: após [merge-pdf:juntar] vários ficheiros, após desbloquear um ficheiro protegido por palavra-passe com [unlock-pdf:Desbloquear PDF], ou após [pdf-to-jpg:conversão de imagens] quando as páginas aumentam.",
    "Интегрируйте сжатие везде, где важен размер: после [merge-pdf:объединения] нескольких файлов, после разблокировки файла с паролем через [unlock-pdf:Разблокировать PDF] или после [pdf-to-jpg:конвертации изображений], когда страницы раздуваются.",
    "Sıkıştırmayı boyutun önemli olduğu her yere entegre edin: birkaç dosyayı [merge-pdf:birleştirdikten] sonra, parola korumalı bir dosyayı [unlock-pdf:PDF kilidini aç] ile açtıktan sonra veya sayfalar büyüyünce [pdf-to-jpg:görüntü dönüştürmenin] ardından.",
  ],
  "extract-pdf-pages": [
    "ملفات الصفحة الواحدة هذه سهلة المشاركة بعد الاستخراج؛ إذا كان الملف المصدر محمياً بكلمة مرور، افتحه أولاً باستخدام [unlock-pdf:إلغاء قفل PDF] ليصبح الشهادة أو النموذج المعزول مقروءاً.",
    "Diese Einseiten-PDFs lassen sich nach der Extraktion bequem teilen. Ist die Ausgangsdatei passwortgeschützt, öffnen Sie sie zuerst mit [unlock-pdf:PDF entsperren], damit das isolierte Zertifikat oder Formular lesbar ist.",
    "These one-page PDFs are easy to share after extraction; if a source file is password-protected, open it first with [unlock-pdf:Unlock PDF] so the isolated certificate or form is readable.",
    "Estos PDFs de una página son fáciles de compartir tras la extracción; si el archivo original está protegido con contraseña, ábrelo primero con [unlock-pdf:Desbloquear PDF] para que el certificado o formulario aislado sea legible.",
    "Ces PDF d'une seule page sont faciles à partager après extraction ; si le fichier source est protégé par mot de passe, ouvrez-le d'abord avec [unlock-pdf:Déverrouiller un PDF] pour que le certificat ou le formulaire isolé soit lisible.",
    "ये एक-पृष्ठ PDF निकालने के बाद साझा करने में आसान हैं; यदि स्रोत फ़ाइल पासवर्ड-सुरक्षित है, तो अलग किए गए प्रमाणपत्र या फॉर्म को पढ़ने के लिए पहले [unlock-pdf:PDF अनलॉक करें] से खोलें।",
    "PDF satu halaman ini mudah dibagikan setelah diekstraksi; jika file sumber dilindungi kata sandi, buka terlebih dahulu dengan [unlock-pdf:Buka Kunci PDF] agar sertifikat atau formulir yang diisolasi dapat dibaca.",
    "Deze eenpagina-PDF's zijn na extractie eenvoudig te delen; als het bronbestand met een wachtwoord beveiligd is, open het dan eerst met [unlock-pdf:PDF ontgrendelen] zodat het geïsoleerde certificaat of formulier leesbaar is.",
    "Estes PDFs de uma página são fáceis de partilhar após a extração; se o ficheiro de origem estiver protegido por palavra-passe, abra-o primeiro com [unlock-pdf:Desbloquear PDF] para que o certificado ou formulário isolado seja legível.",
    "Эти одностраничные PDF удобно делить после извлечения; если исходный файл защищён паролем, сначала откройте его через [unlock-pdf:Разблокировать PDF], чтобы изолированный сертификат или форму можно было прочитать.",
    "Bu tek sayfalık PDF'ler çıkarıldıktan sonra paylaşımı kolaydır; kaynak dosya parola korumalıysa, ayrılan sertifika veya formun okunabilmesi için önce [unlock-pdf:PDF kilidini aç] ile açın.",
  ],
  "flatten-pdf": [
    "تثبّت الخطوط النموذجية في النهاية: املأ نموذجاً، وثبّت النسخة النهائية لأرشيف مستقر، وافتح مصدراً محمياً بكلمة مرور باستخدام [unlock-pdf:إلغاء قفل PDF] عند الحاجة للعودة إليه.",
    "Typische Pipelines flachen am Ende ab: ein Formular ausfüllen, die finale Version für ein beständiges Archiv flachlegen und eine passwortgeschützte Quelle mit [unlock-pdf:PDF entsperren] öffnen, wenn Sie darauf zurückkommen müssen.",
    "Typical pipelines flatten at the end: fill a form, flatten the final version for a stable archive, and unlock a password-protected source with [unlock-pdf:Unlock PDF] when you need to revisit it.",
    "Los flujos de trabajo típicos aplanan al final: completa un formulario, aplana la versión final para un archivo estable y desbloquea una fuente protegida con contraseña con [unlock-pdf:Desbloquear PDF] cuando necesites volver a ella.",
    "Les pipelines typiques aplatissent à la fin : remplir un formulaire, aplatir la version finale pour un archive stable et déverrouiller une source protégée par mot de passe avec [unlock-pdf:Déverrouiller un PDF] lorsque vous devez la reprendre.",
    "विशिष्ट पाइपलाइनें अंत में फ्लैट करती हैं: फॉर्म भरें, स्थिर संग्रह के लिए अंतिम संस्करण फ्लैट करें, और आवश्यकता होने पर पासवर्ड-सुरक्षित स्रोत को [unlock-pdf:PDF अनलॉक करें] से खोलें।",
    "Alur kerja khas meratakan di akhir: isi formulir, ratakan versi akhir untuk arsip yang stabil, dan buka kunci sumber yang dilindungi kata sandi dengan [unlock-pdf:Buka Kunci PDF] saat Anda perlu mengunjunginya kembali.",
    "Typische pijplijnen flaten aan het einde: vul een formulier in, maak de definitieve versie plat voor een stabiel archief en ontgrendel een beveiligde bron met [unlock-pdf:PDF ontgrendelen] wanneer u erop wilt terugkomen.",
    "Os pipelines típicos aplainam no final: preencher um formulário, aplainar a versão final para um arquivo estável e desbloquear uma fonte protegida por palavra-passe com [unlock-pdf:Desbloquear PDF] quando precisar de a revisitar.",
    "Типичные пайплайны завершаются выравниванием: заполните форму, выровняйте финальную версию для стабильного архива и разблокируйте источник с паролем через [unlock-pdf:Разблокировать PDF], если нужно к нему вернуться.",
    "Tipik boru hatları sonda düzleştirir: bir formu doldurun, kalıcı bir arşiv için son sürümü düzleştirin ve geri dönmeniz gerektiğinde parola korumalı kaynağı [unlock-pdf:PDF kilidini aç] ile açın.",
  ],
  "id-card-generator": [
    "بسّط الصور أولاً بـ [id-photo:تحضير صورة الهوية]، ثم بنِ البطاقات هنا، وافتح أرشيفاً محمياً بكلمة مرور باستخدام [unlock-pdf:إلغاء قفل PDF] عند الحاجة لتحديثه.",
    "Vereinfachen Sie Fotos zuerst mit [id-photo:Ausweisfotos vorbereiten], erstellen Sie dann hier die Karten und entsperren Sie ein passwortgeschütztes Archiv mit [unlock-pdf:PDF entsperren], wenn Sie es aktualisieren müssen.",
    "Simplify photos first with [id-photo:ID photo prep], then build cards here and unlock a password-protected archive with [unlock-pdf:Unlock PDF] when you need to update it.",
    "Simplifica las fotos primero con [id-photo:preparación de foto para ID], luego crea las tarjetas aquí y desbloquea un archivo protegido con contraseña con [unlock-pdf:Desbloquear PDF] cuando necesites actualizarlo.",
    "Simplifiez d'abord les photos avec la [id-photo:préparation photo d'identité], puis construisez les badges ici et déverrouillez un archive protégé par mot de passe avec [unlock-pdf:Déverrouiller un PDF] si vous devez le mettre à jour.",
    "पहले [id-photo:आईडी फोटो तैयारी] से फोटो को सरल बनाएं, फिर यहाँ कार्ड बनाएं और अपडेट के लिए पासवर्ड-सुरक्षित अभिलेख को [unlock-pdf:PDF अनलॉक करें] से खोलें।",
    "Sederhanakan foto terlebih dahulu dengan [id-photo:persiapan foto ID], lalu bangun kartu di sini dan buka kunci arsip yang dilindungi kata sandi dengan [unlock-pdf:Buka Kunci PDF] saat perlu memperbaruinya.",
    "Vereenvoudig eerst foto's met [id-photo:ID-fotobewerking], bouw dan kaarten hier en ontgrendel een beveiligd archief met [unlock-pdf:PDF ontgrendelen] wanneer u het wilt bijwerken.",
    "Simplifique primeiro as fotos com [id-photo:preparação de foto para identificação], depois construa os cartões aqui e desbloqueie um arquivo protegido por palavra-passe com [unlock-pdf:Desbloquear PDF] quando precisar de o atualizar.",
    "Сначала упростите фото с помощью [id-photo:подготовки фото на документы], затем создайте карты здесь и разблокируйте архив с паролем через [unlock-pdf:Разблокировать PDF], если нужно его обновить.",
    "Önce [id-photo:kimlik fotoğrafı hazırlama] ile fotoğrafları sadeleştirin, ardından kartları burada oluşturun ve güncellemeniz gerektiğinde parola korumalı arşivi [unlock-pdf:PDF kilidini aç] ile açın.",
  ],
  "invoice-generator": [
    "صدّر، ثم [compress-pdf:اضغط] للبريد الإلكتروني، أو افتح كشفاً محمياً بكلمة مرور باستخدام [unlock-pdf:إلغاء قفل PDF] عند الحاجة لتعديله، أو [pdf-to-text:استخرج النص] للتدقيق المحاسبي.",
    "Exportieren Sie, dann [compress-pdf:komprimieren] für E-Mail, entsperren Sie einen passwortgeschützten Beleg mit [unlock-pdf:PDF entsperren], wenn Sie ihn bearbeiten müssen, oder [pdf-to-text:Text extrahieren] für die Buchhaltung.",
    "Export, then [compress-pdf:compress] for email, unlock a password-protected statement with [unlock-pdf:Unlock PDF] when you need to edit it, or [pdf-to-text:extract text] for bookkeeping.",
    "Exporta y luego [compress-pdf:comprime] para correo electrónico, desbloquea una factura protegida con contraseña con [unlock-pdf:Desbloquear PDF] cuando necesites editarla, o [pdf-to-text:extrae texto] para contabilidad.",
    "Exportez, puis [compress-pdf:compressez] pour un envoi par courriel, déverrouillez un relevé protégé par mot de passe avec [unlock-pdf:Déverrouiller un PDF] si vous devez le modifier, ou [pdf-to-text:extraction de texte] pour la comptabilité.",
    "निर्यात करें, फिर ईमेल के लिए [compress-pdf:कंप्रेस करें], संपादन के लिए पासवर्ड-सुरक्षित विवरण को [unlock-pdf:PDF अनलॉक करें] से खोलें, या बही-खाते के लिए [pdf-to-text:टेक्स्ट निकालें]।",
    "Ekspor, lalu [compress-pdf:ompres] untuk email, buka kunci tagihan yang dilindungi kata sandi dengan [unlock-pdf:Buka Kunci PDF] saat perlu diedit, atau [pdf-to-text:ekstrak teks] untuk pembukuan.",
    "Exporteer, en dan [compress-pdf:comprimeren] voor e-mail, ontgrendel een beveiligde factuur met [unlock-pdf:PDF ontgrendelen] wanneer u die wilt bewerken, of [pdf-to-text:tekst extraheren] voor de boekhouding.",
    "Exporte e depois [compress-pdf:comprima] para e-mail, desbloqueie um documento protegido por palavra-passe com [unlock-pdf:Desbloquear PDF] quando precisar de o editar, ou [pdf-to-text:extraia texto] para contabilidade.",
    "После экспорта [compress-pdf:сожмите] для отправки по почте, разблокируйте документ с паролем через [unlock-pdf:Разблокировать PDF], если нужно его изменить, или [pdf-to-text:извлеките текст] для бухгалтерии.",
    "Dışa aktarın, ardından e-posta için [compress-pdf:sıkıştırın], düzenlemeniz gerektiğinde parola korumalı belgeyi [unlock-pdf:PDF kilidini aç] ile açın veya muhasebe için [pdf-to-text:metin çıkarın].",
  ],
  "letter-generator": [
    "أرفق [cv-builder:سيرة ذاتية] للطلبات، و[merge-pdf:ادمج] الصفحات الداعمة، وافتح المراسلات المحمية بكلمة مرور باستخدام [unlock-pdf:إلغاء قفل PDF] عند العمل عليها.",
    "Für Bewerbungen einen [cv-builder:Lebenslauf] anhängen, [merge-pdf:Zusatzseiten zusammenführen] und passwortgeschützte Korrespondenz mit [unlock-pdf:PDF entsperren] öffnen, wenn Sie daran arbeiten.",
    "Attach a [cv-builder:CV] for applications, [merge-pdf:merge] supporting pages and open password-protected correspondence with [unlock-pdf:Unlock PDF] when you need to work on it.",
    "Adjunta un [cv-builder:CV] para solicitudes, [merge-pdf:fusiona] páginas de soporte y abre la correspondencia protegida con contraseña con [unlock-pdf:Desbloquear PDF] cuando necesites trabajar en ella.",
    "Joignez un [cv-builder:CV] pour les candidatures, [merge-pdf:fusionnez] les pages complémentaires et déverrouillez la correspondance protégée par mot de passe avec [unlock-pdf:Déverrouiller un PDF] si vous devez la reprendre.",
    "आवेदनों के लिए [cv-builder:सीवी] संलग्न करें, सहायक पृष्ठों को [merge-pdf:मर्ज करें] और काम करने के लिए पासवर्ड-सुरक्षित पत्राचार को [unlock-pdf:PDF अनलॉक करें] से खोलें।",
    "Lampirkan [cv-builder:CV] untuk lamaran, [merge-pdf:gabungkan] halaman pendukung, dan buka korespondensi yang dilindungi kata sandi dengan [unlock-pdf:Buka Kunci PDF] saat Anda perlu mengerjakannya.",
    "Voeg een [cv-builder:cv] toe bij sollicitaties, [merge-pdf:voeg samen] ondersteunende pagina's en ontgrendel beveiligde correspondentie met [unlock-pdf:PDF ontgrendelen] wanneer u ermee wilt werken.",
    "Anexe um [cv-builder:CV] para candidaturas, [merge-pdf:combine] páginas de apoio e desbloqueie a correspondência protegida por palavra-passe com [unlock-pdf:Desbloquear PDF] quando precisar de trabalhar nela.",
    "Приложите [cv-builder:резюме] для заявок, [merge-pdf:объедините] дополнительные страницы и разблокируйте переписку с паролем через [unlock-pdf:Разблокировать PDF], когда нужно с ней работать.",
    "Başvurular için bir [cv-builder:CV] ekleyin, destekleyici sayfaları [merge-pdf:birleştirin] ve üzerinde çalışacağınızda parola korumalı yazışmayı [unlock-pdf:PDF kilidini aç] ile açın.",
  ],
  "merge-pdf": [
    "اضغط الناتج المدمج قبل إرساله بالبريد إذا كان ملفك المدمج كبيراً، أو إذا كنت ترفقه ببوابة عميل تفرض حداً للحجم — أداة [compress-pdf:ضغط PDF] تحافظ على الجودة العالية مع تقليل الحجم. إذا كان الملف المدمج محمياً بكلمة مرور، أعد فتحه باستخدام [unlock-pdf:إلغاء قفل PDF] قبل مشاركته، وأزل البيانات الوصفية الخاصة باستخدام محرر [pdf-metadata:بيانات PDF الوصفية] قبل التوزيع.",
    "Komprimieren Sie das zusammengeführte Ergebnis vor dem E-Mail-Versand, wenn Ihre kombinierte Datei groß ist oder wenn Sie sie an ein Kundenportal anhängen, das Größen begrenzt — die [compress-pdf:PDF-Komprimierung] erhält hohe Qualität und verkleinert zugleich die Größe. Ist die zusammengeführte Datei passwortgeschützt, öffnen Sie sie vor dem Teilen erneut mit [unlock-pdf:PDF entsperren] und entfernen Sie private Metadaten mit dem [pdf-metadata:PDF-Metadaten]-Editor vor dem Verteilen.",
    "Compress the merged output before emailing it if your combined file is large, or if you are attaching it to a client portal that limits size — the [compress-pdf:PDF compression] tool keeps quality high while shrinking size. If a merged file is password-protected, open it again with [unlock-pdf:Unlock PDF] before sharing, and remove private metadata with the [pdf-metadata:PDF metadata] editor before distribution.",
    "Comprime el resultado fusionado antes de enviarlo por correo si tu archivo combinado es grande, o si lo estás adjuntando a un portal de cliente que limita el tamaño: la herramienta de [compress-pdf:compresión de PDF] mantiene la alta calidad mientras reduce el tamaño. Si el archivo fusionado está protegido con contraseña, ábrelo de nuevo con [unlock-pdf:Desbloquear PDF] antes de compartirlo y elimina los metadatos privados con el editor de [pdf-metadata:metadatos de PDF] antes de la distribución.",
    "Compressez la sortie fusionnée avant de l'envoyer par e-mail si votre fichier combiné est volumineux, ou si vous le joignez à un portail client qui limite la taille — l'outil de [compress-pdf:compression PDF] maintient une haute qualité tout en réduisant la taille. Si le fichier fusionné est protégé par mot de passe, rouvrez-le avec [unlock-pdf:Déverrouiller un PDF] avant de le partager, et supprimez les métadonnées privées avec l'éditeur de [pdf-metadata:métadonnées PDF] avant la distribution.",
    "यदि आपकी संयुक्त फ़ाइल बड़ी है, तो ईमेल करने से पहले विलित आउटपुट को संपीड़ित करें, या यदि आप इसे एक ग्राहक पोर्टल में संलग्न कर रहे हैं जो आकार सीमित करता है — [compress-pdf:PDF संपीड़न] उपकरण आकार को घटाते हुए गुणवत्ता को उच्च रखता है। यदि विलित फ़ाइल पासवर्ड-सुरक्षित है, तो साझा करने से पहले [unlock-pdf:PDF अनलॉक करें] से उसे फिर खोलें और वितरण से पहले [pdf-metadata:PDF मेटाडेटा] संपादक से निजी मेटाडेटा हटाएं।",
    "Kompres output yang sudah digabungkan sebelum mengirim email jika file gabungan Anda besar, atau jika Anda melampirkannya ke portal klien yang membatasi ukuran — alat [compress-pdf:kompresi PDF] menjaga kualitas tetap tinggi sambil mengecilkan ukuran. Jika file gabungan dilindungi kata sandi, buka lagi dengan [unlock-pdf:Buka Kunci PDF] sebelum membagikannya, dan hapus metadata pribadi dengan editor [pdf-metadata:metadata PDF] sebelum didistribusikan.",
    "Comprimeer de samengevoegde uitvoer vóór het versturen per e-mail als uw gecombineerde bestand groot is, of als u het aan een klantportaal met een groottebeperking toevoegt — de [compress-pdf:PDF-compressie]-tool houdt de kwaliteit hoog terwijl het formaat krimpt. Als het samengevoegde bestand met een wachtwoord beveiligd is, open het opnieuw met [unlock-pdf:PDF ontgrendelen] voordat u het deelt en verwijder privémetagegevens met de [pdf-metadata:PDF-metagegevens]-editor vóór distributie.",
    "Comprima o resultado da junção antes de o enviar por correio eletrónico se o ficheiro combinado for grande, ou se o está a anexar a um portal de clientes que limita o tamanho — a ferramenta [compress-pdf:compressão de PDF] mantém a alta qualidade enquanto reduz o tamanho. Se o ficheiro juntado estiver protegido por palavra-passe, abra-o novamente com [unlock-pdf:Desbloquear PDF] antes de o partilhar e remova metadados privados com o editor [pdf-metadata:metadados de PDF] antes da distribuição.",
    "Сжимайте объединённый результат перед отправкой по почте, если файл большой или вы прикрепляете его к клиентскому порталу с ограничением на размер — инструмент [compress-pdf:сжатия PDF] сохраняет высокое качество при уменьшении размера. Если объединённый файл защищён паролем, откройте его снова через [unlock-pdf:Разблокировать PDF] перед отправкой и удалите приватные метаданные редактором [pdf-metadata:метаданных PDF] перед распространением.",
    "Birleştirilmiş çıktınız büyükse veya boyut sınırı olan bir müşteri portalına ekliyorsanız, e-postayla göndermeden önce sıkıştırın — [compress-pdf:PDF sıkıştırma] aracı boyutu küçültürken kaliteyi yüksek tutar. Birleştirilmiş dosya parola korumalıysa, paylaşmadan önce [unlock-pdf:PDF kilidini aç] ile yeniden açın ve dağıtımdan önce [pdf-metadata:PDF meta verisi] düzenleyicisiyle özel meta verileri kaldırın.",
  ],
  "organize-pdf": [
    "بمجرد وضع الصفحات في مكانها، تملك خطوة التجميع النهائية. ادمج مواد إضافية باستخدام [merge-pdf:دمج PDF]، وافتح مصدراً محمياً بكلمة مرور باستخدام [unlock-pdf:إلغاء قفل PDF] إذا احتجت إلى تعديله، وأزل البيانات الخاصة المضمنة باستخدام [pdf-metadata:تنظيف البيانات الوصفية].",
    "Sobald die Seiten an ihrem Platz sind, gehört Ihnen der finale Zusammenbauschritt. Fügen Sie zusätzliches Material mit [merge-pdf:PDF zusammenfügen] hinzu, entsperren Sie eine passwortgeschützte Quelle mit [unlock-pdf:PDF entsperren], wenn Sie sie überarbeiten müssen, und entfernen Sie eingebettete private Daten mit [pdf-metadata:Metadaten bereinigen].",
    "Once pages are in place, you own the final assembly step. Merge additional material with [merge-pdf:Merge PDF], unlock a password-protected source with [unlock-pdf:Unlock PDF] if you need to revise it, and strip embedded private data with [pdf-metadata:clean metadata].",
    "Una vez que las páginas están en su lugar, tú controlas el paso final de ensamblaje. Fusiona material adicional con [merge-pdf:fusionar PDF], desbloquea una fuente protegida con contraseña con [unlock-pdf:Desbloquear PDF] si necesitas revisarla y elimina datos privados incrustados con [pdf-metadata:limpiar metadatos].",
    "Une fois les pages en place, vous maîtrisez l'étape finale d'assemblage. Fusionnez du matériel supplémentaire avec [merge-pdf:fusionner PDF], déverrouillez une source protégée par mot de passe avec [unlock-pdf:Déverrouiller un PDF] si vous devez la reprendre, et supprimez les données privées intégrées avec [pdf-metadata:nettoyer les métadonnées].",
    "एक बार पृष्ठ अपनी जगह पर होने के बाद, आपके पास अंतिम संयोजन चरण है। [merge-pdf:PDF मिलाएं] के साथ अतिरिक्त सामग्री जोड़ें, संशोधन के लिए पासवर्ड-सुरक्षित स्रोत को [unlock-pdf:PDF अनलॉक करें] से खोलें, और [pdf-metadata:मेटाडेटा साफ़ करें] से एम्बेडेड निजी डेटा हटाएं।",
    "Setelah halaman pada tempatnya, Anda memiliki langkah perakitan akhir. Gabungkan materi tambahan dengan [merge-pdf:gabungkan PDF], buka kunci sumber yang dilindungi kata sandi dengan [unlock-pdf:Buka Kunci PDF] jika perlu merevisinya, dan buang data pribadi yang disematkan dengan [pdf-metadata:bersihkan metadata].",
    "Zodra de pagina's op hun plaats staan, is de laatste assemblagestap aan u. Voeg aanvullend materiaal samen met [merge-pdf:PDF samenvoegen], ontgrendel een beveiligde bron met [unlock-pdf:PDF ontgrendelen] als u die wilt herzien en strip ingebedde privégegevens met [pdf-metadata:metagegevens opschonen].",
    "Uma vez que as páginas estão no lugar, tem o passo final de montagem. Una material adicional com [merge-pdf:juntar PDF], desbloqueie uma fonte protegida por palavra-passe com [unlock-pdf:Desbloquear PDF] se precisar de a rever e remova dados privados incorporados com [pdf-metadata:limpar metadados].",
    "Как только страницы на месте, финальный этап сборки ваш. Объедините дополнительный материал с [merge-pdf:объединением PDF], разблокируйте источник с паролем через [unlock-pdf:Разблокировать PDF], если нужно его изменить, и удалите встроенные приватные данные с помощью [pdf-metadata:очистки метаданных].",
    "Sayfalar yerine oturduğunda son birleştirme adımı size aittir. Ek materyali [merge-pdf:PDF birleştirme] ile ekleyin, düzenlemeniz gerekiyorsa parola korumalı kaynağı [unlock-pdf:PDF kilidini aç] ile açın ve gömülü özel verileri [pdf-metadata:meta verileri temizleme] ile çıkarın.",
  ],
  "password-generator": [
    "المفاتيح المولّدة مفيدة عند إدخال كلمة مرور في [unlock-pdf:إلغاء قفل PDF] لفتح ملف محمي، ويمكن إقرانها بـ [hash-generator:تجزئة checksums] و[base64:ترميز للتخزين الآمن].",
    "Generierte Schlüssel sind nützlich, wenn Sie ein Passwort in [unlock-pdf:PDF entsperren] eingeben müssen, um eine geschützte Datei zu öffnen; kombinieren Sie sie mit [hash-generator:Hash-Prüfsummen] und [base64:base64-Kodierung für sichere Speicherung].",
    "Generated keys are useful when you need to enter a password in [unlock-pdf:Unlock PDF] to open a protected file; combine them with [hash-generator:hash checksums] and [base64:encoding for safe storage].",
    "Las claves generadas son útiles cuando necesitas introducir una contraseña en [unlock-pdf:Desbloquear PDF] para abrir un archivo protegido; combínalas con [hash-generator:checksums de hash] y [base64:codificación para almacenamiento seguro].",
    "Les clés générées sont utiles lorsque vous devez saisir un mot de passe dans [unlock-pdf:Déverrouiller un PDF] pour ouvrir un fichier protégé ; associez-les à [hash-generator:les sommes de contrôle de hachage] et à [base64:l'encodage pour un stockage sûr].",
    "उत्पन्न कुंजियाँ तब उपयोगी हैं जब सुरक्षित फ़ाइल खोलने के लिए [unlock-pdf:PDF अनलॉक करें] में पासवर्ड दर्ज करना हो; इन्हें [hash-generator:हैश चेकसम] और [base64:सुरक्षित संग्रहण के लिए एन्कोडिंग] के साथ जोड़ें।",
    "Kunci yang dihasilkan berguna saat Anda perlu memasukkan kata sandi di [unlock-pdf:Buka Kunci PDF] untuk membuka file yang dilindungi; pasangkan dengan [hash-generator:hash checksum] dan [base64:enkoding untuk penyimpanan aman].",
    "Gegenereerde sleutels zijn handig wanneer u een wachtwoord moet invoeren in [unlock-pdf:PDF ontgrendelen] om een beveiligd bestand te openen; combineer ze met [hash-generator:hash-checksommen] en [base64:codering voor veilige opslag].",
    "As chaves geradas são úteis quando precisa de introduzir uma palavra-passe no [unlock-pdf:Desbloquear PDF] para abrir um ficheiro protegido; combine-as com as [hash-generator:somas de verificação hash] e com a [base64:codificação para armazenamento seguro].",
    "Сгенерированные ключи пригодятся, когда нужно ввести пароль в [unlock-pdf:Разблокировать PDF], чтобы открыть защищённый файл; сочетайте их с [hash-generator:хеш-контрольными суммами] и [base64:кодированием для безопасного хранения].",
    "Oluşturulan anahtarlar, korumalı bir dosyayı açmak için [unlock-pdf:PDF kilidini aç] içinde parolayı girmeniz gerektiğinde faydalıdır; bunları [hash-generator:hash sağlama toplamları] ve [base64:güvenli saklama için kodlama] ile eşleştirin.",
  ],
  "pdf-editor": [
    "اللمسة النهائية الشائعة تقرن تصحيح النص بـ [compress-pdf:الضغط] و[watermark-pdf:العلامة المائية]؛ وإذا كان المصدر محمياً بكلمة مرور فافتحه باستخدام [unlock-pdf:إلغاء قفل PDF] قبل الإرسال.",
    "Der übliche letzte Durchgang kombiniert Textkorrekturen mit [compress-pdf:Komprimierung] und [watermark-pdf:Wasserzeichen]; ist die Quelle passwortgeschützt, öffnen Sie sie vor dem Versand mit [unlock-pdf:PDF entsperren].",
    "The common final pass pairs text corrections with [compress-pdf:compression] and [watermark-pdf:watermarking]; if the source is password-protected, open it with [unlock-pdf:Unlock PDF] before dispatch.",
    "La pasada final habitual combina las correcciones de texto con [compress-pdf:compresión] y [watermark-pdf:marcas de agua]; si el archivo original está protegido con contraseña, ábrelo con [unlock-pdf:Desbloquear PDF] antes del envío.",
    "La passe finale courante associe les corrections de texte à la [compress-pdf:compression] et au [watermark-pdf:filigrane] ; si la source est protégée par mot de passe, ouvrez-la avec [unlock-pdf:Déverrouiller un PDF] avant l'envoi.",
    "सामान्य अंतिम पास संपादन को [compress-pdf:संपीड़न] और [watermark-pdf:वॉटरमार्किंग] के साथ जोड़ता है; यदि स्रोत पासवर्ड-सुरक्षित है, तो भेजने से पहले [unlock-pdf:PDF अनलॉक करें] से खोलें।",
    "Pass akhir yang umum memadukan koreksi teks dengan [compress-pdf:kompresi] dan [watermark-pdf:watermarking]; jika sumbernya dilindungi kata sandi, buka dengan [unlock-pdf:Buka Kunci PDF] sebelum dikirim.",
    "De gangbare laatste doorloop combineert tekstcorrecties met [compress-pdf:compressie] en [watermark-pdf:watermerken]; als de bron met een wachtwoord beveiligd is, open die dan met [unlock-pdf:PDF ontgrendelen] vóór verzending.",
    "A passagem final comum combina as correções de texto com [compress-pdf:compressão] e [watermark-pdf:marca de água]; se a origem estiver protegida por palavra-passe, abra-a com [unlock-pdf:Desbloquear PDF] antes do envio.",
    "Типичный финальный проход сочетает правки с [compress-pdf:сжатием] и [watermark-pdf:нанесением водяного знака]; если источник защищён паролем, откройте его через [unlock-pdf:Разблокировать PDF] перед отправкой.",
    "Yaygın son geçiş, metin düzeltmelerini [compress-pdf:sıkıştırma] ve [watermark-pdf:filigran ekleme] ile birleştirir; kaynak parola korumalıysa gönderimden önce [unlock-pdf:PDF kilidini aç] ile açın.",
  ],
  "pdf-metadata": [
    "التسليم الاحترافي غالبًا ما يكون: [compress-pdf:اضغط]، [watermark-pdf:ضع علامة على الهوية]، املأ البيانات الوصفية، وافتح ملفاً محمياً بكلمة مرور باستخدام [unlock-pdf:إلغاء قفل PDF] إذا احتجت إلى تعديله.",
    "Eine professionelle Übergabe sieht oft so aus: [compress-pdf:komprimieren], [watermark-pdf:Identität markieren], Metadaten ausfüllen und eine passwortgeschützte Datei mit [unlock-pdf:PDF entsperren] öffnen, wenn Sie sie überarbeiten müssen.",
    "A professional handoff is often: [compress-pdf:compress], [watermark-pdf:mark identity], fill in metadata, and unlock a password-protected file with [unlock-pdf:Unlock PDF] if you need to revise it.",
    "Una entrega profesional frecuentemente es: [compress-pdf:comprimir], [watermark-pdf:marcar identidad], completar metadatos y desbloquear un archivo protegido con contraseña con [unlock-pdf:Desbloquear PDF] si necesitas revisarlo.",
    "Une remise professionnelle suit souvent : [compress-pdf:compresser], [watermark-pdf:marquer l'identité], remplir les métadonnées et déverrouiller un fichier protégé par mot de passe avec [unlock-pdf:Déverrouiller un PDF] si vous devez le reprendre.",
    "एक पेशेवर हैंडऑफ़ अक्सर होता है: [compress-pdf:कंप्रेस] करें, [watermark-pdf:पहचान चिह्नित करें], मेटाडेटा भरें, और संशोधन के लिए पासवर्ड-सुरक्षित फ़ाइल को [unlock-pdf:PDF अनलॉक करें] से खोलें।",
    "Serah terima profesional sering kali: [compress-pdf:kompresi], [watermark-pdf:cap identitas], isi metadata, dan buka kunci file yang dilindungi kata sandi dengan [unlock-pdf:Buka Kunci PDF] jika perlu merevisinya.",
    "Een professionele overdracht is vaak: [compress-pdf:comprimeren], [watermark-pdf:merkteken markeren], metadata invullen en een beveiligd bestand ontgrendelen met [unlock-pdf:PDF ontgrendelen] als u het wilt herzien.",
    "Uma entrega profissional é frequentemente: [compress-pdf:comprimir], [watermark-pdf:marcar identidade], preencher metadados e desbloquear um ficheiro protegido por palavra-passe com [unlock-pdf:Desbloquear PDF] se precisar de o rever.",
    "Профессиональная передача часто включает: [compress-pdf:сжатие], [watermark-pdf:нанесение маркера идентификации], заполнение метаданных и разблокировку файла с паролем через [unlock-pdf:Разблокировать PDF], если нужно его изменить.",
    "Profesyonel bir teslim genellikle şöyledir: [compress-pdf:sıkıştırın], [watermark-pdf:kimlik işaretleyin], meta veriyi doldurun ve düzenlemeniz gerekiyorsa parola korumalı dosyayı [unlock-pdf:PDF kilidini aç] ile açın.",
  ],
  "pdf-redaction": [
    "قبل التوزيع الخارجي: اسقط المحتوى المحدد، نظّف [pdf-metadata:البيانات الوصفية] للبيانات الخفية، وافتح مصدراً محمياً بكلمة مرور باستخدام [unlock-pdf:إلغاء قفل PDF] قبل العمل عليه.",
    "Vor externer Verteilung: die konkreten Inhalte schwärzen, [pdf-metadata:Metadaten] auf versteckte Daten bereinigen und eine passwortgeschützte Quelle mit [unlock-pdf:PDF entsperren] öffnen, bevor Sie daran arbeiten.",
    "Before external distribution: redact the specific content, clean [pdf-metadata:metadata] for hidden data, and unlock a password-protected source with [unlock-pdf:Unlock PDF] before you work on it.",
    "Antes de la distribución externa: censura el contenido específico, limpia los [pdf-metadata:metadatos] para eliminar datos ocultos y desbloquea una fuente protegida con contraseña con [unlock-pdf:Desbloquear PDF] antes de trabajar en ella.",
    "Avant la distribution externe : caviardez le contenu spécifique, nettoyez les [pdf-metadata:métadonnées] pour les données cachées et déverrouillez une source protégée par mot de passe avec [unlock-pdf:Déverrouiller un PDF] avant de la reprendre.",
    "बाहरी वितरण से पहले: विशिष्ट सामग्री रिडैक्ट करें, छिपे हुए डेटा के लिए [pdf-metadata:मेटाडेटा] साफ़ करें, और काम शुरू करने से पहले पासवर्ड-सुरक्षित स्रोत को [unlock-pdf:PDF अनलॉक करें] से खोलें।",
    "Sebelum distribusi eksternal: redaksi konten spesifik, bersihkan [pdf-metadata:metadata] untuk data tersembunyi, dan buka kunci sumber yang dilindungi kata sandi dengan [unlock-pdf:Buka Kunci PDF] sebelum mengerjakannya.",
    "Vóór externe distributie: bewerk de specifieke inhoud, reinig [pdf-metadata:metadata] voor verborgen gegevens en ontgrendel een beveiligde bron met [unlock-pdf:PDF ontgrendelen] voordat u ermee werkt.",
    "Antes de distribuição externa: redija o conteúdo específico, limpe [pdf-metadata:metadados] para dados ocultos e desbloqueie uma fonte protegida por palavra-passe com [unlock-pdf:Desbloquear PDF] antes de trabalhar nela.",
    "Перед внешним распространением: редактируйте конкретное содержимое, очищайте [pdf-metadata:метаданные] от скрытых данных и разблокируйте источник с паролем через [unlock-pdf:Разблокировать PDF] перед работой с ним.",
    "Dışarıya dağıtımdan önce: belirli içeriği karartın, gizli veriler için [pdf-metadata:meta veriyi] temizleyin ve üzerinde çalışmadan önce parola korumalı kaynağı [unlock-pdf:PDF kilidini aç] ile açın.",
  ],
  "pdf-to-text": [
    "بعد الاستخراج والتعديل، أعد بناء PDF محدث باستخدام أدوات في جميع أنحاء المجموعة، ثم [merge-pdf:ادمج] و[compress-pdf:اضغط] المنتج النهائي، واستخدم [unlock-pdf:إلغاء قفل PDF] إذا احتجت إلى إعادة فتح مصدر محمي.",
    "Nach dem Extrahieren und Bearbeiten erstellen Sie mit Werkzeugen aus der gesamten Suite ein aktualisiertes PDF neu und [merge-pdf:fügen] und [compress-pdf:komprimieren] das Endprodukt; nutzen Sie [unlock-pdf:PDF entsperren], wenn Sie eine geschützte Quelle erneut öffnen müssen.",
    "After extracting and editing, rebuild an updated PDF with tools throughout the suite, then [merge-pdf:merge] and [compress-pdf:compress] the final product, and use [unlock-pdf:Unlock PDF] if you need to reopen a protected source.",
    "Después de extraer y editar, reconstruye un PDF actualizado con herramientas de toda la suite, luego [merge-pdf:fúnelo] y [compress-pdf:comprímelo] y usa [unlock-pdf:Desbloquear PDF] si necesitas volver a abrir una fuente protegida.",
    "Après avoir extrait et édité, reconstruisez un PDF mis à jour avec les outils de la suite, puis [merge-pdf:fusionnez] et [compress-pdf:compressez] le produit final, et utilisez [unlock-pdf:Déverrouiller un PDF] si vous devez rouvrir une source protégée.",
    "निकालने और संपादित करने के बाद, सुइट के टूल से एक अद्यतन PDF बनाएं, फिर अंतिम उत्पाद का [merge-pdf:विलय] और [compress-pdf:संपीड़न] करें, और सुरक्षित स्रोत को फिर खोलने के लिए [unlock-pdf:PDF अनलॉक करें] का उपयोग करें।",
    "Setelah mengekstrak dan mengedit, bangun kembali PDF yang diperbarui dengan alat di seluruh suite, lalu [merge-pdf:gabungkan] dan [compress-pdf:kecilkan] produk akhir, dan gunakan [unlock-pdf:Buka Kunci PDF] jika perlu membuka kembali sumber yang dilindungi.",
    "Na het extraheren en bewerken, bouw je een bijgewerkt PDF op met tools uit de suite, en [merge-pdf:voeg] en [compress-pdf:comprimeer] vervolgens het finale product; gebruik [unlock-pdf:PDF ontgrendelen] als je een beveiligde bron opnieuw wilt openen.",
    "Depois de extrair e editar, reconstrua um PDF atualizado com ferramentas de toda a suíte, depois [merge-pdf:junte] e [compress-pdf:comprima] o produto final e use [unlock-pdf:Desbloquear PDF] se precisar de reabrir uma fonte protegida.",
    "После извлечения и редактирования восстановите обновлённый PDF с помощью инструментов набора, затем [merge-pdf:объедините] и [compress-pdf:сожмите] финальный продукт, а если нужно снова открыть защищённый источник, используйте [unlock-pdf:Разблокировать PDF].",
    "Çıkarıp düzenledikten sonra, paketteki araçlarla güncel bir PDF oluşturun, ardından nihai ürünü [merge-pdf:birleştirin] ve [compress-pdf:sıkıştırın]; korumalı bir kaynağı yeniden açmanız gerekiyorsa [unlock-pdf:PDF kilidini aç] kullanın.",
  ],
  "split-pdf": [
    "هل يمكنني تقسيم ملف PDF دون تثبيت برنامج؟ نعم — يتم كل شيء في المتصفح، فلا يُطلب تثبيت أي شيء أبداً. هل يؤدي التقسيم إلى تدهور جودة الطباعة؟ لا؛ تحافظ الصفحات المستخرجة على متجهاتها وخطوطها المضمنة ودقتها الأصلية. ما الصيغ التي يمكنني تقسيمها؟ أي ملف PDF، بما في ذلك الممسوح ضوئياً والمحمي بكلمة مرور بمجرد إزالة كلمة المرور باستخدام [unlock-pdf:إلغاء قفل PDF]. هل يوجد حد للصفحات؟ لا يوجد سقف مصطنع؛ الحد الوحيد هو الذاكرة المتاحة على جهازك.",
    "Kann ich ein PDF ohne Softwareinstallation aufteilen? Ja — alles läuft im Browser, sodass nie eine Installation erforderlich ist. Verschlechtert das Aufteilen die Druckqualität? Nein; extrahierte Seiten behalten ihre ursprünglichen Vektoren, eingebetteten Schriften und ihre Auflösung. Welche Formate kann ich aufteilen? Jedes PDF, einschließlich gescannter und passwortgeschützter Dateien, sobald das Passwort mit [unlock-pdf:PDF entsperren] entfernt wurde. Gibt es eine Seitenbegrenzung? Es gibt keine künstliche Obergrenze; die einzige Grenze ist der Arbeitsspeicher Ihres Geräts.",
    "Can I split a PDF without installing software? Yes — everything runs in the browser, so no installation is ever required. Will splitting degrade print quality? No; extracted pages keep their original vectors, embedded fonts and resolution. Which formats can I split? Any PDF, including scanned and password-protected files once the password has been removed with [unlock-pdf:Unlock PDF]. Is there a page limit? There is no artificial cap; the only limit is the memory your device has available.",
    "¿Puedo dividir un PDF sin instalar software? Sí, todo funciona en el navegador, por lo que nunca se requiere instalación. ¿La división degrada la calidad de impresión? No; las páginas extraídas conservan sus vectores originales, fuentes incrustadas y resolución. ¿Qué formatos puedo dividir? Cualquier PDF, incluidos escaneados y protegidos con contraseña una vez que la contraseña se haya eliminado con [unlock-pdf:Desbloquear PDF]. ¿Hay un límite de páginas? No hay un límite artificial; la única restricción es la memoria disponible en tu dispositivo.",
    "Puis-je séparer un PDF sans installer de logiciel ? Oui — tout fonctionne dans le navigateur, donc aucune installation n'est jamais requise. La séparation dégrade-t-elle la qualité d'impression ? Non ; les pages extraites conservent leurs vecteurs, polices intégrées et résolution d'origine. Quels formats puis-je séparer ? Tout PDF, y compris les fichiers scannés et protégés par mot de passe une fois que celui-ci a été supprimé avec [unlock-pdf:Déverrouiller un PDF]. Y a-t-il une limite de pages ? Il n'y a aucune limite artificielle ; la seule limite est la mémoire disponible sur votre appareil.",
    "क्या मैं बिना सॉफ़्टवेयर इंस्टॉल किए PDF को विभाजित कर सकता हूं? हाँ — सब कुछ ब्राउज़र में चलता है, इसलिए कभी भी इंस्टॉलेशन की आवश्यकता नहीं है। क्या विभाजन प्रिंट गुणवत्ता घटाएगा? नहीं; निकाले गए पृष्ठ अपने मूल वेक्टर, एम्बेडेड फ़ॉन्ट और रिज़ॉल्यूशन बनाए रखते हैं। मैं कौन से प्रारूप विभाजित कर सकता हूं? कोई भी PDF, जिसमें स्कैन और पासवर्ड-सुरक्षित फ़ाइलें शामिल हैं एक बार पासवर्ड [unlock-pdf:PDF अनलॉक करें] से हटा दिया जाए। क्या कोई पृष्ठ सीमा है? कोई कृत्रिम सीमा नहीं है; एकमात्र सीमा आपके डिवाइस की उपलब्ध मेमोरी है।",
    "Bisakah saya memisahkan PDF tanpa menginstal perangkat lunak? Ya — semuanya berjalan di browser, sehingga tidak perlu instalasi. Apakah pemisahan akan menurunkan kualitas cetak? Tidak; halaman yang diekstrak mempertahankan vektor, font tertanam, dan resolusi aslinya. Format mana yang bisa saya pisahkan? PDF apa pun, termasuk pindahan dan file yang dilindungi kata sandi setelah kata sandi dihapus dengan [unlock-pdf:Buka Kunci PDF]. Apakah ada batas halaman? Tidak ada batasan buatan; satu-satunya batasan adalah memori yang tersedia di perangkat Anda.",
    "Kan ik een PDF splitsen zonder software te installeren? Ja — alles draait in de browser, dus installatie is nooit nodig. Gaat de printkwaliteit achteruit door te splitsen? Nee; geëxtraheerde pagina's behouden hun oorspronkelijke vectoren, ingebedde lettertypen en resolutie. Welke formaten kan ik splitsen? Elke PDF, waaronder gescande en met een wachtwoord beveiligde bestanden, zodra het wachtwoord met [unlock-pdf:PDF ontgrendelen] is verwijderd. Is er een paginalimiet? Er is geen kunstmatige bovengrens; de enige limiet is het geheugen dat uw apparaat beschikbaar heeft.",
    "Posso dividir um PDF sem instalar software? Sim — tudo funciona no navegador, pelo que nunca é necessária nenhuma instalação. A divisão degradará a qualidade de impressão? Não; as páginas extraídas mantêm os seus vetores originais, fontes incorporadas e resolução. Que formatos posso dividir? Qualquer PDF, incluindo digitalizações e ficheiros protegidos por palavra-passe, uma vez que a palavra-passe tenha sido removida com [unlock-pdf:Desbloquear PDF]. Existe algum limite de páginas? Não existe limite artificial; o único limite é a memória disponível no seu dispositivo.",
    "Могу ли я разделить PDF без установки программного обеспечения? Да — всё работает в браузере, поэтому установка никогда не требуется. Снизит ли разделение качество печати? Нет; извлечённые страницы сохраняют исходные векторы, встроенные шрифты и разрешение. Какие форматы можно разделить? Любой PDF, включая отсканированные и защищённые паролем файлы после удаления пароля с помощью [unlock-pdf:Разблокировать PDF]. Есть ли ограничение на количество страниц? Нет искусственного лимита; единственный предел — доступная память устройства.",
    "Yazılım kurmadan bir PDF'i bölebilir miyim? Evet — her şey tarayıcıda çalışır, bu yüzden kurulum asla gerekmez. Bölme baskı kalitesini düşürür mü? Hayır; ayıklanan sayfalar orijinal vektörlerini, gömülü yazı tiplerini ve çözünürlüklerini korur. Hangi formatları bölebilirim? [unlock-pdf:PDF kilidini aç] ile parola kaldırıldıktan sonra taranmış ve parola korumalı dosyalar dahil her türlü PDF'i bölebilirsiniz. Sayfa sınırı var mı? Yapay bir sınır yoktur; tek sınır cihazınızın kullanılabilir belleğidir.",
  ],
};

const sec = (heading, paragraphs) => ({ heading, paragraphs });
const faq = (q, a) => ({ q, a });
const article = (title, description, keywords, sections, faqs) => ({
  slug: "unlock-pdf",
  title,
  description,
  keywords,
  readingTime: 6,
  sections,
  faqs,
});

const ARTICLES = {
  en: article(
    "Unlock PDF Online Free: Remove a PDF Password",
    "Remove a PDF password online free with ChooseTools. Enter the password you know, unlock the PDF locally in your browser and download a usable copy — no uploads.",
    ["unlock pdf", "remove a pdf password", "remove password from pdf", "pdf unlock online free", "open password protected pdf", "decrypt pdf online", "pdf password remover"],
    [
      sec("Why a PDF Needs Unlocking", [
        "Bank statements, signed contracts and archived reports often arrive password-protected. [unlock-pdf:Unlock PDF] removes that barrier when you know the password, so you can read, print or edit the document again.",
        "The tool does not bypass security: you must enter the existing user password. It simply opens the file locally and gives you an unprotected copy to work with.",
      ]),
      sec("How to Remove a PDF Password", [
        "Open the tool, choose your PDF and enter the password you already know.",
        "The file is decrypted in the browser and each page is rendered to a clean, unlocked PDF you can download immediately. Because the unlocked copy is made from page images, selectable text and form fields are not preserved — keep the original if you need to edit text.",
      ]),
      sec("What You Need Before You Start", [
        "You need the correct user password. Owner-only restrictions may allow opening without a password, but a locked file still requires the credential its sender shared.",
        "If the password is lost, this tool cannot guess or recover it; ask the sender for the password or the original unprotected file. For a fresh passphrase to share with collaborators, the suite's [password-generator:password generator] creates strong random keys in a second.",
      ]),
      sec("Privacy of Local Unlocking", [
        "Sending a confidential document to a remote service just to remove a password defeats the purpose of keeping it private.",
        "Here the decryption runs on your machine: no account, no upload, no watermark, and the same behavior on Windows, macOS, Linux and mobile browsers. Close the tab and nothing about your document is stored on our servers.",
      ]),
      sec("When Unlocking Fits Your Workflow", [
        "A password-protected merge can be reopened with [unlock-pdf:Unlock PDF] before [pdf-editor:editing] or removing sensitive details with [pdf-redaction:redaction]. Afterwards tidy the file with [pdf-metadata:clean metadata] or shrink it with [compress-pdf:compression] for email.",
        "The unlocked copy keeps the page layout and visuals, making it easy to print, share or archive.",
      ]),
      sec("Keep Only the Copies You Need", [
        "An unlocked PDF is easier to work with but also easier to forward. Store it carefully and delete old copies when you no longer need them.",
        "Share sensitive documents through a channel separate from any passwords or access details, and keep the original protected file for your records.",
      ]),
    ],
    [
      faq("Do I need the PDF password?", "Yes. Enter the existing user password to decrypt the file; this tool does not bypass or guess passwords."),
      faq("Will the unlocked PDF keep selectable text?", "No. The unlocked copy is rendered from page images, so text and form fields are not selectable. Keep the original if you need to edit text."),
      faq("Does my file get uploaded?", "No. Decryption and rendering happen locally in your browser; the file and password never leave your device."),
      faq("Is unlocking free?", "Yes. There is no account, watermark or upload — the tool runs in any modern browser on desktop or mobile."),
      faq("Can I unlock a PDF when I forgot the password?", "No. Password recovery is not possible here; request the password or an unprotected copy from the document's sender."),
    ],
  ),
  de: article(
    "PDF online entsperren — Passwort entfernen",
    "Entfernen Sie ein PDF-Passwort kostenlos online: Geben Sie das bekannte Passwort ein, entsperren Sie die Datei lokal im Browser und laden Sie eine nutzbare Kopie herunter – ohne Upload.",
    ["PDF entsperren", "PDF-Passwort entfernen", "Passwort von PDF entfernen", "PDF online entsperren", "geschütztes PDF öffnen", "PDF entschlüsseln", "PDF ohne Passwort öffnen"],
    [
      sec("Warum ein PDF entsperrt werden muss", [
        "Kontoauszüge, unterschriebene Verträge und archivierte Berichte kommen oft passwortgeschützt an. [unlock-pdf:PDF entsperren] entfernt diese Hürde, wenn Sie das Passwort kennen, damit Sie das Dokument wieder lesen, drucken oder bearbeiten können.",
        "Das Tool umgeht keinen Schutz: Sie müssen das vorhandene Benutzerpasswort eingeben. Es öffnet die Datei lediglich lokal und erstellt eine ungeschützte Kopie.",
      ]),
      sec("So entfernen Sie ein PDF-Passwort", [
        "Öffnen Sie das Tool, wählen Sie Ihr PDF und geben Sie das bekannte Passwort ein.",
        "Die Datei wird im Browser entschlüsselt und jede Seite als saubere, entsperrte PDF-Seite gerendert, die Sie sofort herunterladen können. Da die entsperrte Kopie aus Seitenbildern besteht, bleiben auswählbarer Text und Formularfelder nicht erhalten – behalten Sie das Original, wenn Sie Text bearbeiten müssen.",
      ]),
      sec("Was Sie vorher brauchen", [
        "Sie brauchen das richtige Benutzerpasswort. Eine reine Besitzerbeschränkung erlaubt das Öffnen manchmal ohne Passwort, aber eine gesperrte Datei benötigt weiterhin das vom Absender geteilte Passwort.",
        "Ist das Passwort verloren, kann es dieses Tool nicht erraten oder wiederherstellen. Bitten Sie den Absender um das Passwort oder die ungeschützte Originaldatei. Für eine neue Passphrase erstellt [password-generator:der Passwort-Generator] im Handumdrehen starke Zufallsschlüssel.",
      ]),
      sec("Datenschutz beim lokalen Entsperren", [
        "Ein vertrauliches Dokument nur zum Entfernen des Passworts an einen externen Dienst zu senden, widerspricht dem Zweck von Privatsphäre.",
        "Hier läuft die Entschlüsselung auf Ihrem Rechner: kein Konto, kein Upload, kein Wasserzeichen – unter Windows, macOS, Linux und in mobilen Browsern gleich. Schließen Sie den Tab: Auf unseren Servern wird nichts über Ihr Dokument gespeichert.",
      ]),
      sec("Wann Entsperren in den Workflow passt", [
        "Eine passwortgeschützte Zusammenführung lässt sich mit [unlock-pdf:PDF entsperren] wieder öffnen, bevor Sie [pdf-editor:Änderungen] vornehmen oder mit [pdf-redaction:Schwärzungen] sensible Details entfernen. Danach bereinigen Sie die Datei mit [pdf-metadata:Metadaten bereinigen] oder verkleinern sie mit [compress-pdf:Komprimierung] für E-Mails.",
        "Die entsperrte Kopie behält Seitenlayout und Darstellung und lässt sich so leicht drucken, teilen und archivieren.",
      ]),
      sec("Nur die Kopien behalten, die Sie brauchen", [
        "Eine entsperrte PDF ist leichter zu bearbeiten, aber auch leichter weiterzuleiten. Bewahren Sie sie sorgfältig auf und löschen Sie alte Kopien, wenn Sie sie nicht mehr brauchen.",
        "Teilen Sie sensible Dokumente über einen anderen Kanal als Passwörter oder Zugangsdaten und bewahren Sie das geschützte Original als Beleg auf.",
      ]),
    ],
    [
      faq("Brauche ich das PDF-Passwort?", "Ja. Geben Sie das vorhandene Benutzerpasswort ein, um die Datei zu entschlüsseln; das Tool umgeht oder errät keine Passwörter."),
      faq("Bleibt in der entsperrten PDF auswählbarer Text erhalten?", "Nein. Die entsperrte Kopie wird aus Seitenbildern erstellt, daher sind Text und Formularfelder nicht auswählbar. Behalten Sie das Original, wenn Sie Text bearbeiten müssen."),
      faq("Wird meine Datei hochgeladen?", "Nein. Entschlüsselung und Darstellung laufen lokal in Ihrem Browser; Datei und Passwort verlassen Ihr Gerät nicht."),
      faq("Ist das Entsperren kostenlos?", "Ja. Ohne Konto, Wasserzeichen oder Upload funktioniert das Tool in jedem modernen Browser auf Desktop und Mobilgerät."),
      faq("Kann ich ein PDF mit vergessenem Passwort entsperren?", "Nein. Eine Passwortwiederherstellung ist hier nicht möglich; bitten Sie den Absender um das Passwort oder eine ungeschützte Kopie."),
    ],
  ),
  es: article(
    "Desbloquear PDF online gratis: quitar contraseña",
    "Quita la contraseña de un PDF gratis online: introduce la contraseña que conoces, desbloquea el archivo localmente en el navegador y descarga una copia usable sin subirlo.",
    ["desbloquear pdf", "quitar contraseña pdf", "eliminar contraseña de pdf", "desbloquear pdf online gratis", "abrir pdf protegido con contraseña", "descifrar pdf online", "pdf sin contraseña"],
    [
      sec("Por qué hay que desbloquear un PDF", [
        "Los extractos bancarios, los contratos firmados y los informes archivados suelen llegar protegidos con contraseña. [unlock-pdf:Desbloquear PDF] elimina esa barrera cuando conoces la contraseña, para que puedas leer, imprimir o editar el documento de nuevo.",
        "La herramienta no elude la seguridad: debes introducir la contraseña de usuario existente. Solo abre el archivo localmente y te entrega una copia sin protección para trabajar con ella.",
      ]),
      sec("Cómo quitar la contraseña de un PDF", [
        "Abre la herramienta, elige tu PDF e introduce la contraseña que ya conoces.",
        "El archivo se descifra en el navegador y cada página se representa como una PDF limpia y desbloqueada que puedes descargar al instante. Como la copia desbloqueada se genera a partir de imágenes de página, no se conservan el texto seleccionable ni los campos de formulario; guarda el original si necesitas editar el texto.",
      ]),
      sec("Qué necesitas antes de empezar", [
        "Necesitas la contraseña de usuario correcta. Las restricciones de propietario a veces permiten abrir sin contraseña, pero un archivo bloqueado sigue requiriendo la credencial que compartió el remitente.",
        "Si pierdes la contraseña, esta herramienta no puede adivinarla ni recuperarla. Pide la contraseña o el archivo original sin protección al remitente. Para crear una frase nueva que compartir, [password-generator:el generador de contraseñas] crea claves aleatorias fuertes en un segundo.",
      ]),
      sec("Privacidad del desbloqueo local", [
        "Enviar un documento confidencial a un servicio remoto solo para quitar la contraseña contradice el propósito de mantenerlo privado.",
        "Aquí el descifrado ocurre en tu equipo: sin cuenta, sin subida, sin marca de agua y con el mismo comportamiento en Windows, macOS, Linux y navegadores móviles. Cierra la pestaña y nada sobre tu documento se guarda en nuestros servidores.",
      ]),
      sec("Cuándo conviene desbloquear", [
        "Una fusión protegida con contraseña puede volver a abrirse con [unlock-pdf:Desbloquear PDF] antes de [pdf-editor:editarla] o de eliminar datos sensibles con [pdf-redaction:el censurado]. Después limpia el archivo con [pdf-metadata:limpiar metadatos] o redúcelo con [compress-pdf:compresión] para el correo.",
        "La copia desbloqueada conserva el diseño y el aspecto de las páginas, por lo que es fácil imprimirla, compartirla o archivarla.",
      ]),
      sec("Conserva solo las copias que necesitas", [
        "Un PDF desbloqueado es más fácil de usar, pero también de reenviar. Guárdalo con cuidado y borra las copias antiguas cuando ya no las necesites.",
        "Comparte los documentos sensibles por un canal distinto del de las contraseñas o credenciales, y conserva el archivo protegido original como registro.",
      ]),
    ],
    [
      faq("¿Necesito la contraseña del PDF?", "Sí. Introduce la contraseña de usuario existente para descifrar el archivo; esta herramienta no elude ni adivina contraseñas."),
      faq("¿La copia desbloqueada mantiene el texto seleccionable?", "No. La copia se genera a partir de imágenes de las páginas, así que el texto y los campos de formulario no son seleccionables. Guarda el original si necesitas editar el texto."),
      faq("¿Se sube mi archivo?", "No. El descifrado y el renderizado ocurren localmente en tu navegador; el archivo y la contraseña nunca salen de tu dispositivo."),
      faq("¿Es gratis el desbloqueo?", "Sí. Sin cuenta, marca de agua ni subida: la herramienta funciona en cualquier navegador moderno de escritorio o móvil."),
      faq("¿Puedo desbloquear un PDF si olvidé la contraseña?", "No. Aquí no es posible recuperar contraseñas; pide la contraseña o una copia sin protección a quien envió el documento."),
    ],
  ),
  fr: article(
    "Déverrouiller un PDF en ligne : retirer le mot de passe",
    "Retirez gratuitement le mot de passe d'un PDF en ligne avec ChooseTools : saisissez le mot de passe connu, déverrouillez le fichier localement dans le navigateur et téléchargez une copie lisible, sans envoi.",
    ["déverrouiller pdf", "retirer mot de passe pdf", "supprimer mot de passe pdf", "déverrouiller pdf en ligne", "ouvrir pdf protégé par mot de passe", "déchiffrer pdf", "pdf sans mot de passe"],
    [
      sec("Pourquoi déverrouiller un PDF", [
        "Les relevés bancaires, les contrats signés et les rapports archivés arrivent souvent protégés par un mot de passe. [unlock-pdf:Déverrouiller un PDF] lève cet obstacle lorsque vous connaissez le mot de passe, afin de pouvoir relire, imprimer ou modifier le document.",
        "L'outil ne contourne aucune sécurité : vous devez saisir le mot de passe utilisateur existant. Il ouvre simplement le fichier localement et vous remet une copie sans protection à utiliser.",
      ]),
      sec("Comment retirer le mot de passe d'un PDF", [
        "Ouvrez l'outil, choisissez votre PDF et saisissez le mot de passe que vous connaissez déjà.",
        "Le fichier est déchiffré dans le navigateur et chaque page est rendue sous forme de PDF propre et déverrouillé, prêt à télécharger. La copie déverrouillée étant composée d'images de pages, le texte sélectionnable et les champs de formulaire ne sont pas conservés : gardez l'original si vous devez modifier le texte.",
      ]),
      sec("Ce qu'il faut préparer", [
        "Il vous faut le bon mot de passe utilisateur. Une restriction de propriétaire peut parfois autoriser l'ouverture sans mot de passe, mais un fichier verrouillé demande toujours le code communiqué par l'expéditeur.",
        "Si le mot de passe est perdu, cet outil ne peut ni le deviner ni le récupérer. Demandez le mot de passe ou la version non protégée à l'expéditeur. Pour créer une nouvelle phrase secrète, [password-generator:le générateur de mots de passe] produit des clés aléatoires solides en une seconde.",
      ]),
      sec("Confidentialité du déverrouillage local", [
        "Envoyer un document confidentiel à un service distant uniquement pour retirer un mot de passe va à l'encontre de la confidentialité recherchée.",
        "Ici, le déchiffrement s'effectue sur votre machine : aucun compte, aucun envoi, aucun filigrane, et le même comportement sous Windows, macOS, Linux et sur les navigateurs mobiles. Fermez l'onglet : rien concernant votre document n'est stocké sur nos serveurs.",
      ]),
      sec("Quand déverrouiller est utile", [
        "Une fusion protégée par mot de passe peut être rouverte avec [unlock-pdf:Déverrouiller un PDF] avant de [pdf-editor:modifier le texte] ou de retirer des données sensibles avec [pdf-redaction:le caviardage]. Ensuite, nettoyez le fichier avec [pdf-metadata:nettoyer les métadonnées] ou réduisez-le avec la [compress-pdf:compression] pour l'e-mail.",
        "La copie déverrouillée conserve la mise en page et l'apparence des pages : impression, partage et archivage restent simples.",
      ]),
      sec("Ne gardez que les copies nécessaires", [
        "Un PDF déverrouillé est plus facile à utiliser, mais aussi à transmettre. Conservez-le avec soin et supprimez les anciennes copies dès qu'elles ne servent plus.",
        "Partagez les documents sensibles sur un canal différent de celui des mots de passe ou des identifiants, et gardez le fichier protégé d'origine comme trace.",
      ]),
    ],
    [
      faq("Ai-je besoin du mot de passe du PDF ?", "Oui. Saisissez le mot de passe utilisateur existant pour déchiffrer le fichier ; cet outil ne contourne ni ne devine les mots de passe."),
      faq("La copie déverrouillée garde-t-elle un texte sélectionnable ?", "Non. Elle est générée à partir d'images de pages : le texte et les champs de formulaire ne sont pas sélectionnables. Conservez l'original si vous devez modifier le texte."),
      faq("Mon fichier est-il envoyé en ligne ?", "Non. Le déchiffrement et le rendu ont lieu localement dans votre navigateur ; le fichier et le mot de passe ne quittent jamais votre appareil."),
      faq("Le déverrouillage est-il gratuit ?", "Oui. Sans compte, filigrane ni envoi, l'outil fonctionne dans tout navigateur moderne sur ordinateur ou mobile."),
      faq("Puis-je déverrouiller un PDF dont j'ai oublié le mot de passe ?", "Non. La récupération de mot de passe n'est pas possible ici ; demandez le mot de passe ou une copie non protégée à l'expéditeur."),
    ],
  ),
  hi: article(
    "PDF अनलॉक करें ऑनलाइन: PDF पासवर्ड हटाएँ",
    "ChooseTools के साथ PDF का पासवर्ड मुफ़्त में हटाएँ: ज्ञात पासवर्ड दर्ज करें, फ़ाइल को ब्राउज़र में स्थानीय रूप से अनलॉक करें और बिना अपलोड किए उपयोगी प्रति डाउनलोड करें।",
    ["pdf अनलॉक करें", "pdf पासवर्ड हटाएँ", "pdf से पासवर्ड हटाएँ", "pdf अनलॉक ऑनलाइन", "पासवर्ड-सुरक्षित pdf खोलें", "pdf डिक्रिप्ट करें", "बिना पासवर्ड pdf खोलें"],
    [
      sec("PDF को अनलॉक क्यों करें", [
        "बैंक विवरण, हस्ताक्षरित अनुबंध और संग्रहीत रिपोर्ट अक्सर पासवर्ड-सुरक्षित आती हैं। [unlock-pdf:PDF अनलॉक करें] पासवर्ड जानने पर यह बाधा हटा देता है, ताकि आप दस्तावेज़ को फिर पढ़, प्रिंट या संपादित कर सकें।",
        "यह टूल सुरक्षा को दरकिनार नहीं करता: आपको मौजूदा उपयोगकर्ता पासवर्ड दर्ज करना होगा। यह केवल फ़ाइल को स्थानीय रूप से खोलता है और काम करने के लिए असुरक्षित प्रति देता है।",
      ]),
      sec("PDF का पासवर्ड कैसे हटाएँ", [
        "टूल खोलें, अपनी PDF चुनें और पहले से ज्ञात पासवर्ड दर्ज करें।",
        "फ़ाइल ब्राउज़र में डिक्रिप्ट होती है और हर पृष्ठ को साफ़, अनलॉक की गई PDF के रूप में प्रस्तुत किया जाता है, जिसे आप तुरंत डाउनलोड कर सकते हैं। अनलॉक की गई प्रति पृष्ठों की छवियों से बनी होने के कारण चयन योग्य टेक्स्ट और फ़ॉर्म फ़ील्ड सुरक्षित नहीं रहते—यदि टेक्स्ट संपादित करना है तो मूल फ़ाइल रखें।",
      ]),
      sec("शुरू करने से पहले क्या चाहिए", [
        "आपको सही उपयोगकर्ता पासवर्ड चाहिए। कभी-कभी सिर्फ़ स्वामी प्रतिबंध बिना पासवर्ड खोलने देते हैं, परंतु बंद फ़ाइल के लिए भेजने वाले द्वारा साझा किया गया पासवर्ड आवश्यक होता है।",
        "पासवर्ड खो जाने पर यह टूल उसे न तो अनुमान लगा सकता है और न ही वसू सकता है; भेजने वाले से पासवर्ड या मूल असुरक्षित फ़ाइल मांगें। नया वाक्यांश बनाने के लिए [password-generator:पासवर्ड जेनरेटर] एक सेकंड में मज़बूत यादृच्छिक कुंजियाँ बनाता है।",
      ]),
      sec("स्थानीय अनलॉक की गोपनीयता", [
        "गोपनीय दस्तावेज़ को सिर्फ़ पासवर्ड हटाने के लिए दूरस्थ सेवा पर भेजना उसकी गोपनीयता के उद्देश्य को ही खत्म कर देता है।",
        "यहाँ डिक्रिप्ट आपके उपकरण पर होता है: कोई खाता नहीं, अपलोड नहीं, वॉटरमार्क नहीं, और Windows, macOS, Linux तथा मोबाइल ब्राउज़रों में एक जैसा व्यवहार। टैब बंद करते ही आपके दस्तावेज़ की कोई जानकारी हमारे सर्वर पर नहीं रहती।",
      ]),
      sec("वर्कफ़्लो में अनलॉक कब उपयोगी है", [
        "पासवर्ड-सुरक्षित मर्ज की गई फ़ाइल को [pdf-editor:संपादन] या [pdf-redaction:रेडैक्शन] से संवेदनशील जानकारी हटाने से पहले [unlock-pdf:PDF अनलॉक करें] से दोबारा खोला जा सकता है। उसके बाद [pdf-metadata:मेटाडेटा साफ़ करें] या ईमेल के लिए [compress-pdf:संपीड़न] करें।",
        "अनलॉक की गई प्रति पृष्ठों की लेआउट और रूप बनाए रखती है, जिससे उसे प्रिंट, साझा या संग्रहीत करना आसान हो जाता है।",
      ]),
      sec("केवल वही प्रतियाँ रखें जिनकी ज़रूरत है", [
        "अनलॉक की गई PDF काम में आसान होती है, परंतु उसे आगे भेजना भी आसान होता है। इसे सावधानी से रखें और पुरानी प्रतियाँ तभी हटाएँ जब उनकी आवश्यकता न रहे।",
        "संवेदनशील दस्तावेज़ पासवर्ड या पहुँच विवरण से अलग चैनल से साझा करें और रिकॉर्ड के लिए मूल सुरक्षित फ़ाइल बनाए रखें।",
      ]),
    ],
    [
      faq("क्या मुझे PDF पासवर्ड चाहिए?", "हाँ। फ़ाइल को डिक्रिप्ट करने के लिए मौजूदा उपयोगकर्ता पासवर्ड दर्ज करें; यह टूल पासवर्ड दरकिनार या अनुमान नहीं लगाता।"),
      faq("क्या अनलॉक की गई PDF में चयन योग्य टेक्स्ट रहता है?", "नहीं। यह प्रति पृष्ठों की छवियों से बनी होती है, इसलिए टेक्स्ट और फ़ॉर्म फ़ील्ड चयन योग्य नहीं होते। टेक्स्ट संपादित करने के लिए मूल फ़ाइल रखें।"),
      faq("क्या मेरी फ़ाइल अपलोड होती है?", "नहीं। डिक्रिप्ट और रेंडरिंग आपके ब्राउज़र में स्थानीय रूप से होते हैं; फ़ाइल और पासवर्ड आपके उपकरण से बाहर नहीं जाते।"),
      faq("क्या अनलॉक मुफ़्त है?", "हाँ। कोई खाता, वॉटरमार्क या अपलोड नहीं—यह टूल डेस्कटॉप और मोबाइल के किसी भी आधुनिक ब्राउज़र में चलता है।"),
      faq("क्या मैं भूला हुआ पासवर्ड वाली PDF अनलॉक कर सकता हूँ?", "नहीं। यहाँ पासवर्ड वसूली संभव नहीं है; दस्तावेज़ भेजने वाले से पासवर्ड या असुरक्षित प्रति मांगें।"),
    ],
  ),
  id: article(
    "Buka Kunci PDF Online Gratis: Hapus Kata Sandi PDF",
    "Hapus kata sandi PDF gratis online dengan ChooseTools: masukkan kata sandi yang Anda tahu, buka kunci berkas secara lokal di browser dan unduh salinan yang bisa dipakai tanpa mengunggahnya.",
    ["buka kunci pdf", "hapus kata sandi pdf", "menghapus kata sandi dari pdf", "buka kunci pdf online gratis", "buka pdf yang dilindungi kata sandi", "dekripsi pdf online", "pdf tanpa kata sandi"],
    [
      sec("Mengapa PDF perlu dibuka kuncinya", [
        "Laporan bank, kontrak yang ditandatangani dan arsip laporan sering kali datang dengan kata sandi. [unlock-pdf:Buka Kunci PDF] menghilangkan hambatan itu bila Anda mengetahui kata sandinya, sehingga dokumen bisa dibaca, dicetak atau disunting kembali.",
        "Alat ini tidak menembus keamanan: Anda harus memasukkan kata sandi pengguna yang sudah ada. Alat ini hanya membuka berkas secara lokal dan memberi Anda salinan tanpa perlindungan untuk dikerjakan.",
      ]),
      sec("Cara menghapus kata sandi PDF", [
        "Buka alatnya, pilih PDF Anda dan masukkan kata sandi yang sudah Anda ketahui.",
        "Berkas didekripsi di browser dan setiap halaman dirender menjadi PDF yang bersih dan terbuka, siap diunduh. Karena salinan yang terbuka dibuat dari gambar halaman, teks yang bisa dipilih dan kolom formulir tidak dipertahankan—simpan berkas asli jika Anda perlu menyunting teks.",
      ]),
      sec("Yang Anda butuhkan sebelum mulai", [
        "Anda memerlukan kata sandi pengguna yang benar. Pembatasan pemilik kadang mengizinkan pembukaan tanpa kata sandi, tetapi berkas yang terkunci tetap memerlukan kredensial yang dibagikan pengirim.",
        "Jika kata sandi hilang, alat ini tidak dapat menebak atau memulihkannya; minta kata sandi atau berkas asli tanpa perlindungan kepada pengirim. Untuk frasa baru yang ingin dibagikan, [password-generator:pembuat kata sandi] menghasilkan kunci acak yang kuat dalam sekejap.",
      ]),
      sec("Privasi pembukaan kunci secara lokal", [
        "Mengirim dokumen rahasia ke layanan jarak jauh hanya untuk menghapus kata sandi bertentangan dengan tujuan menjaga privasi.",
        "Di sini dekripsi berjalan di perangkat Anda: tanpa akun, tanpa unggahan, tanpa tanda air, dan perilaku yang sama di Windows, macOS, Linux serta browser seluler. Tutup tab dan tidak ada data dokumen Anda yang tersimpan di server kami.",
      ]),
      sec("Kapan pembukaan kunci cocok dengan alur kerja", [
        "Gabungan berkas yang dilindungi kata sandi dapat dibuka kembali dengan [unlock-pdf:Buka Kunci PDF] sebelum [pdf-editor:menyuntingnya] atau menghapus detail sensitif dengan [pdf-redaction:penghitaman]. Setelah itu bersihkan berkas dengan [pdf-metadata:membersihkan metadata] atau perkecil dengan [compress-pdf:kompresi] untuk email.",
        "Salinan yang terbuka mempertahankan tata letak dan tampilan halaman, sehingga mudah dicetak, dibagikan atau diarsipkan.",
      ]),
      sec("Simpan hanya salinan yang Anda perlukan", [
        "PDF yang terbuka lebih mudah dikerjakan, tetapi juga lebih mudah diteruskan. Simpan dengan hati-hati dan hapus salinan lama bila sudah tidak diperlukan.",
        "Bagikan dokumen sensitif melalui kanal yang berbeda dari kanal kata sandi atau kredensial, dan simpan berkas asli yang dilindungi sebagai catatan.",
      ]),
    ],
    [
      faq("Apakah saya memerlukan kata sandi PDF?", "Ya. Masukkan kata sandi pengguna yang ada untuk mendekripsi berkas; alat ini tidak menembus atau menebak kata sandi."),
      faq("Apakah salinan yang terbuka mempertahankan teks yang bisa dipilih?", "Tidak. Salinan itu dibuat dari gambar halaman, jadi teks dan kolom formulir tidak bisa dipilih. Simpan berkas asli jika Anda perlu menyunting teks."),
      faq("Apakah berkas saya diunggah?", "Tidak. Dekripsi dan rendering terjadi secara lokal di browser Anda; berkas dan kata sandi tidak pernah meninggalkan perangkat."),
      faq("Apakah pembukaan kunci gratis?", "Ya. Tanpa akun, tanda air atau unggahan—alat ini berjalan di browser modern apa pun, di desktop maupun seluler."),
      faq("Bisakah saya membuka PDF jika kata sandinya terlupa?", "Tidak. Pemulihan kata sandi tidak mungkin di sini; minta kata sandi atau salinan tanpa perlindungan kepada pengirim dokumen."),
    ],
  ),
  nl: article(
    "PDF online ontgrendelen: wachtwoord verwijderen",
    "Verwijder gratis online een PDF-wachtwoord met ChooseTools: voer het bekende wachtwoord in, ontgrendel het bestand lokaal in de browser en download een bruikbare kopie zonder upload.",
    ["pdf ontgrendelen", "pdf-wachtwoord verwijderen", "wachtwoord uit pdf halen", "pdf online ontgrendelen", "beveiligde pdf openen", "pdf ontsleutelen", "pdf zonder wachtwoord openen"],
    [
      sec("Waarom een PDF ontgrendeld moet worden", [
        "Bankafschriften, ondertekende contracten en gearchiveerde rapporten worden vaak met een wachtwoord geleverd. [unlock-pdf:PDF ontgrendelen] verwijdert die drempel wanneer u het wachtwoord kent, zodat u het document opnieuw kunt lezen, printen of bewerken.",
        "De tool omzeilt geen beveiliging: u moet het bestaande gebruikerswachtwoord invoeren. Hij opent het bestand alleen lokaal en geeft u een onbeveiligde kopie om mee te werken.",
      ]),
      sec("Hoe verwijdert u een PDF-wachtwoord", [
        "Open de tool, kies uw PDF en voer het wachtwoord in dat u al kent.",
        "Het bestand wordt in de browser ontsleuteld en elke pagina wordt als schone, ontgrendelde PDF weergegeven die u direct kunt downloaden. Omdat de ontgrendelde kopie uit pagina-afbeeldingen bestaat, blijven selecteerbare tekst en formulier velden niet bewaard — houd het origineel als u tekst wilt bewerken.",
      ]),
      sec("Wat u nodig heeft voordat u begint", [
        "U heeft het juiste gebruikerswachtwoord nodig. Beperkingen voor eigenaren kunnen openen zonder wachtwoord soms toestaan, maar een vergrendeld bestand vereist nog steeds de code die de afzender deelde.",
        "Als het wachtwoord verloren is, kan deze tool het niet raden of herstellen. Vraag de afzender om het wachtwoord of het oorspronkelijke onbeveiligde bestand. Voor een nieuwe frase genereert [password-generator:de wachtwoordgenerator] in een seconde sterke willekeurige sleutels.",
      ]),
      sec("Privacy bij lokaal ontgrendelen", [
        "Een vertrouwelijk document naar een externe dienst sturen alleen om het wachtwoord te verwijderen, gaat in tegen het doel van privacy.",
        "Hier vindt ontsleuteling op uw eigen apparaat plaats: geen account, geen upload, geen watermerk en hetzelfde gedrag op Windows, macOS, Linux en mobiele browsers. Sluit het tabblad en er wordt niets over uw document op onze servers opgeslagen.",
      ]),
      sec("Wanneer ontgrendelen in uw workflow past", [
        "Een samengevoegd bestand met wachtwoord kan opnieuw worden geopend met [unlock-pdf:PDF ontgrendelen] voordat u [pdf-editor:wijzigingen aanbrengt] of gevoelige details verwijdert met [pdf-redaction:doorhalen]. Daarna ruimt u het bestand op met [pdf-metadata:metagegevens opschonen] of verkleint u het met [compress-pdf:compressie] voor e-mail.",
        "De ontgrendelde kopie behoudt de pagina-indeling en het uiterlijk, waardoor printen, delen en archiveren eenvoudig blijft.",
      ]),
      sec("Bewaar alleen de kopieën die u nodig heeft", [
        "Een ontgrendelde PDF is makkelijker te gebruiken, maar ook makkelijker door te sturen. Bewaar hem zorgvuldig en verwijder oude kopieën zodra u ze niet meer nodig heeft.",
        "Deel gevoelige documenten via een ander kanaal dan wachtwoorden of toegangsgegevens, en houd het oorspronkelijke beveiligde bestand als administratie.",
      ]),
    ],
    [
      faq("Heeft u het PDF-wachtwoord nodig?", "Ja. Voer het bestaande gebruikerswachtwoord in om het bestand te ontsleutelen; deze tool omzeilt of raadt geen wachtwoorden."),
      faq("Blijft er selecteerbare tekst in de ontgrendelde PDF?", "Nee. De kopie wordt uit pagina-afbeeldingen opgebouwd, dus tekst en formulier velden zijn niet selecteerbaar. Houd het origineel als u tekst wilt bewerken."),
      faq("Wordt mijn bestand geüpload?", "Nee. Ontsleuteling en weergave verlopen lokaal in uw browser; bestand en wachtwoord verlaten uw apparaat niet."),
      faq("Is ontgrendelen gratis?", "Ja. Geen account, watermerk of upload — de tool werkt in elke moderne browser op desktop en mobiel."),
      faq("Kan ik een PDF ontgrendelen waarvan ik het wachtwoord ben vergeten?", "Nee. Wachtwoordherstel is hier niet mogelijk; vraag de afzender om het wachtwoord of een onbeveiligde kopie."),
    ],
  ),
  pt: article(
    "Desbloquear PDF online grátis: remover palavra-passe",
    "Remova a palavra-passe de um PDF grátis online com a ChooseTools: introduza a palavra-passe que conhece, desbloqueie o ficheiro localmente no navegador e descarregue uma cópia utilizável sem carregar nada.",
    ["desbloquear pdf", "remover palavra-passe de pdf", "tirar palavra-passe do pdf", "desbloquear pdf online grátis", "abrir pdf protegido por palavra-passe", "desencriptar pdf online", "pdf sem palavra-passe"],
    [
      sec("Porquê desbloquear um PDF", [
        "Extratos bancários, contratos assinados e relatórios arquivados chegam frequentemente protegidos por palavra-passe. [unlock-pdf:Desbloquear PDF] remove esse obstáculo quando conhece a palavra-passe, para poder ler, imprimir ou editar o documento novamente.",
        "A ferramenta não contorna a segurança: tem de introduzir a palavra-passe de utilizador existente. Limita-se a abrir o ficheiro localmente e a entregar-lhe uma cópia sem proteção para trabalhar.",
      ]),
      sec("Como remover a palavra-passe de um PDF", [
        "Abra a ferramenta, escolha o seu PDF e introduza a palavra-passe que já conhece.",
        "O ficheiro é desencriptado no navegador e cada página é apresentada como um PDF limpo e desbloqueado, pronto a descarregar. Como a cópia desbloqueada é feita a partir de imagens das páginas, o texto selecionável e os campos de formulário não são preservados — mantenha o original se precisar de editar texto.",
      ]),
      sec("O que precisa antes de começar", [
        "Precisa da palavra-passe de utilizador correta. Restrições de proprietário podem às vezes permitir a abertura sem palavra-passe, mas um ficheiro bloqueado continua a exigir a credencial partilhada pelo remetente.",
        "Se a palavra-passe se perder, esta ferramenta não a consegue adivinhar nem recuperar; peça a palavra-passe ou o ficheiro original sem proteção ao remetente. Para criar uma nova frase, o [password-generator:gerador de palavras-passe] cria chaves aleatórias fortes em segundos.",
      ]),
      sec("Privacidade do desbloqueio local", [
        "Enviar um documento confidencial para um serviço remoto apenas para remover uma palavra-passe contraria o objetivo de manter a privacidade.",
        "Aqui a desencriptação corre no seu dispositivo: sem conta, sem carregamento, sem marca de água e com o mesmo comportamento no Windows, macOS, Linux e em navegadores móveis. Feche o separador e nada sobre o seu documento fica nos nossos servidores.",
      ]),
      sec("Quando o desbloqueio se encaixa no fluxo de trabalho", [
        "Uma junção protegida por palavra-passe pode ser reaberta com [unlock-pdf:Desbloquear PDF] antes de [pdf-editor:editar o texto] ou de remover dados sensíveis com [pdf-redaction:ocultação]. Depois limpe o ficheiro com [pdf-metadata:limpar metadados] ou reduza-o com [compress-pdf:compressão] para e-mail.",
        "A cópia desbloqueada mantém a disposição e a aparência das páginas, pelo que imprimir, partilhar ou arquivar continua simples.",
      ]),
      sec("Guarde apenas as cópias de que precisa", [
        "Um PDF desbloqueado é mais fácil de usar, mas também de reenviar. Guarde-o com cuidado e elimine cópias antigas quando já não forem necessárias.",
        "Partilhe documentos sensíveis num canal diferente do das palavras-passe ou credenciais e mantenha o ficheiro protegido original como registo.",
      ]),
    ],
    [
      faq("Preciso da palavra-passe do PDF?", "Sim. Introduza a palavra-passe de utilizador existente para desencriptar o ficheiro; esta ferramenta não contorna nem adivinha palavras-passe."),
      faq("A cópia desbloqueada mantém texto selecionável?", "Não. A cópia é gerada a partir de imagens das páginas, pelo que o texto e os campos de formulário não são selecionáveis. Mantenha o original se precisar de editar texto."),
      faq("O meu ficheiro é carregado?", "Não. A desencriptação e a apresentação ocorrem localmente no navegador; o ficheiro e a palavra-passe nunca saem do seu dispositivo."),
      faq("O desbloqueio é grátis?", "Sim. Sem conta, marca de água ou carregamento — a ferramenta funciona em qualquer navegador moderno, em computador ou telemóvel."),
      faq("Posso desbloquear um PDF cuja palavra-passe esqueci?", "Não. A recuperação de palavras-passe não é possível aqui; peça a palavra-passe ou uma cópia sem proteção a quem enviou o documento."),
    ],
  ),
  ar: article(
    "إلغاء قفل PDF عبر الإنترنت: إزالة كلمة المرور",
    "أزل كلمة مرور PDF مجانًا عبر الإنترنت مع ChooseTools: أدخل كلمة المرور التي تعرفها، وافتح الملف محليًا في المتصفح، ونزّل نسخة قابلة للاستخدام دون رفعها إلى أي خدمة.",
    ["إلغاء قفل PDF", "إزالة كلمة مرور PDF", "فتح PDF محمي بكلمة مرور", "إلغاء قفل PDF عبر الإنترنت", "فك تشفير PDF", "إزالة كلمة مرور من PDF", "فتح ملف PDF"],
    [
      sec("لماذا يحتاج ملف PDF إلى إلغاء القفل", [
        "تصل كشوفات الحسابات والعقود الموقّعة والتقارير المؤرشفة غالبًا محمية بكلمة مرور. يزيل [unlock-pdf:إلغاء قفل PDF] هذا الحاجز عندما تعرف كلمة المرور، فتتمكن من قراءة الملف أو طباعته أو تعديله مجددًا.",
        "لا تتجاوز الأداة أي حماية: يجب إدخال كلمة مرور المستخدم الحالية. كل ما تفعله هو فتح الملف محليًا وإعطاؤك نسخة غير محمية للعمل عليها.",
      ]),
      sec("كيف تزيل كلمة مرور PDF", [
        "افتح الأداة، واختر ملف PDF، ثم أدخل كلمة المرور التي تعرفها.",
        "يُفك تشفير الملف داخل المتصفح، وتُرسم كل صفحة كنسخة PDF نظيفة وغير مقفلة يمكنك تنزيلها فورًا. وبما أن النسخة غير المقفلة تتكون من صور للصفحات، فإن النص القابل للتحديد وحقول النماذج لا تُحفظ؛ احتفظ بالأصل إذا كنت بحاجة لتعديل النص.",
      ]),
      sec("ما الذي تحتاجه قبل البدء", [
        "تحتاج إلى كلمة مرور المستخدم الصحيحة. قد تسمح قيود المالك أحيانًا بالفتح دون كلمة مرور، لكن الملف المقفل يحتاج دائمًا إلى كلمة المرور التي شاركها المرسل.",
        "إذا نسيت كلمة المرور، لا تستطيع الأداة تخمينها أو استعادتها؛ اطلب كلمة المرور أو النسخة غير المحمية من المرسل. ولإنشاء عبارة مرور جديدة للمشاركة، يوفّر [password-generator:مولّد كلمات المرور] مفاتيح عشوائية قوية في ثانية.",
      ]),
      sec("الخصوصية عند إلغاء القفل محليًا", [
        "إرسال مستند سري إلى خدمة بعيدة لمجرد إزالة كلمة المرور يتعارض مع حرصك على الخصوصية.",
        "هنا يحدث فك التشفير على جهازك: لا حساب، ولا رفع، ولا علامة مائية، والسلوك نفسه على Windows وmacOS وLinux ومتصفحات الهاتف. أغلق علامة التبويب ولن يُخزَّن أي شيء عن مستندك على خوادمنا.",
      ]),
      sec("متى يناسب إلغاء القفل سير عملك", [
        "يمكن إعادة فتح ملف مدمج محمي بكلمة مرور باستخدام [unlock-pdf:إلغاء قفل PDF] قبل [pdf-editor:التحرير] أو إزالة التفاصيل الحساسة بـ [pdf-redaction:الشطب]. بعد ذلك نظّف الملف بـ [pdf-metadata:تنظيف البيانات الوصفية] أو صغّره بـ [compress-pdf:الضغط] للبريد الإلكتروني.",
        "تحافظ النسخة غير المقفلة على تخطيط الصفحات ومظهرها، فيسهل طباعتها ومشاركتها وأرشفتها.",
      ]),
      sec("النسخ التي تحتاجها فقط", [
        "ملف PDF غير مقفل أسهل في العمل وأسهل أيضًا في إعادة الإرسال؛ احفظه بعناية واحذف النسخ القديمة عندما لم تعد بحاجة إليها.",
        "شارك المستندات الحساسة عبر قناة مختلفة عن قناة كلمات المرور أو بيانات الوصول، واحتفظ بالملف المحمي الأصل كسجل.",
      ]),
    ],
    [
      faq("هل أحتاج إلى كلمة مرور PDF؟", "نعم. أدخل كلمة مرور المستخدم الحالية لفك تشفير الملف؛ لا تتجاوز الأداة كلمات المرور ولا تخمّنها."),
      faq("هل تحتفظ النسخة غير المقفلة بنص قابل للتحديد؟", "لا. تُنتَج النسخة من صور الصفحات، لذا لا يكون النص أو حقول النماذج قابلة للتحديد. احتفظ بالأصل إذا كنت بحاجة لتعديل النص."),
      faq("هل يُرفع ملفي؟", "لا. يحدث فك التشفير والعرض محليًا في متصفحك؛ لا يغادر الملف أو كلمة المرور جهازك."),
      faq("هل إلغاء القفل مجاني؟", "نعم. لا حساب ولا علامة مائية ولا رفع؛ تعمل الأداة في أي متصفح حديث على الحاسوب أو الهاتف."),
      faq("هل يمكنني إلغاء قفل PDF نسيت كلمة مروره؟", "لا. لا يمكن هنا استعادة كلمات المرور؛ اطلب كلمة المرور أو نسخة غير محمية من مرسل المستند."),
    ],
  ),
  ru: article(
    "Разблокировать PDF онлайн: удалить пароль",
    "Удалите пароль из PDF бесплатно онлайн с ChooseTools: введите известный пароль, разблокируйте файл локально в браузере и скачайте готовую копию без загрузки на сервер.",
    ["разблокировать pdf", "удалить пароль из pdf", "снять пароль с pdf", "разблокировать pdf онлайн", "открыть pdf с паролем", "расшифровать pdf онлайн", "pdf без пароля"],
    [
      sec("Зачем разблокировать PDF", [
        "Выписки из банка, подписанные контракты и архивные отчёты часто приходят с паролем. [unlock-pdf:Разблокировать PDF] убирает это препятствие, когда пароль известен: документ снова можно читать, печатать и редактировать.",
        "Инструмент не обходит защиту: нужно ввести существующий пароль пользователя. Он лишь локально открывает файл и отдаёт незащищённую копию для работы.",
      ]),
      sec("Как удалить пароль из PDF", [
        "Откройте инструмент, выберите свой PDF и введите уже известный пароль.",
        "Файл расшифровывается в браузере, и каждая страница выводится как чистый разблокированный PDF, готовый к скачиванию. Поскольку разблокированная копия состоит из изображений страниц, выделяемый текст и поля форм не сохраняются — оставьте оригинал, если нужно править текст.",
      ]),
      sec("Что понадобится перед началом", [
        "Нужен правильный пароль пользователя. Ограничения владельца иногда допускают открытие без пароля, но заблокированный файл всё равно требует код, который прислал отправитель.",
        "Если пароль утерян, инструмент не сможет его угадать или восстановить: попросите пароль или незащищённый оригинал у отправителя. Для новой секретной фразы [password-generator:генератор паролей] создаёт стойкие случайные ключи за секунду.",
      ]),
      sec("Конфиденциальность локальной разблокировки", [
        "Отправлять конфиденциальный документ в удалённый сервис только ради снятия пароля — значит противоречить цели сохранения приватности.",
        "Здесь расшифровка идёт на вашем устройстве: без аккаунта, загрузки и водяного знака, одинаково в Windows, macOS, Linux и мобильных браузерах. Закройте вкладку — на наших серверах не останется сведений о вашем документе.",
      ]),
      sec("Когда разблокировка подходит для рабочего процесса", [
        "Файл с паролем можно открыть заново через [unlock-pdf:Разблокировать PDF] перед тем, как [pdf-editor:внести правки] или убрать конфиденциальные сведения через [pdf-redaction:редактирование]. Затем очистите файл через [pdf-metadata:очистку метаданных] или уменьшите его через [compress-pdf:сжатие] для почты.",
        "Разблокированная копия сохраняет разметку и внешний вид страниц, поэтому её удобно печатать, пересылать и архивировать.",
      ]),
      sec("Оставляйте только нужные копии", [
        "Разблокированный PDF удобнее использовать, но и проще переслать дальше. Храните его аккуратно и удаляйте старые копии, когда они больше не нужны.",
        "Отправляйте конфиденциальные документы по каналу, отличному от канала паролей и учётных данных, а защищённый оригинал сохраните для отчётности.",
      ]),
    ],
    [
      faq("Нужен ли пароль PDF?", "Да. Введите существующий пароль пользователя, чтобы расшифровать файл; инструмент не обходит и не угадывает пароли."),
      faq("Сохранится ли в разблокированном PDF выделяемый текст?", "Нет. Копия создаётся из изображений страниц, поэтому текст и поля форм не выделяются. Оставьте оригинал, если нужно редактировать текст."),
      faq("Загружается ли мой файл?", "Нет. Расшифровка и вывод страниц происходят локально в браузере; файл и пароль не покидают устройство."),
      faq("Бесплатна ли разблокировка?", "Да. Без аккаунта, водяного знака и загрузки — инструмент работает в любом современном браузере на компьютере или телефоне."),
      faq("Можно ли разблокировать PDF, если я забыл пароль?", "Нет. Восстановление пароля здесь невозможно; запросите пароль или незащищённую копию у отправителя документа."),
    ],
  ),
  tr: article(
    "PDF kilidini aç: PDF parolasını kaldır",
    "ChooseTools ile PDF parolasını ücretsiz kaldırın: bildiğiniz parolayı girin, dosyayı tarayıcıda yerel olarak açın ve yüklemeden kullanılabilir bir kopya indirin.",
    ["pdf kilidini aç", "pdf parolasını kaldır", "pdf şifresini kaldır", "pdf kilidini aç online", "parola korumalı pdf aç", "pdf şifresini çöz", "parolasız pdf aç"],
    [
      sec("PDF neden kilidini açılmalı", [
        "Banka ekstreleri, imzalı sözleşmeler ve arşivlenmiş raporlar çoğu zaman parola korumalı gelir. [unlock-pdf:PDF kilidini aç], parolayı bildiğinizde bu engeli kaldırır; belgeyi yeniden okuyabilir, yazdırabilir veya düzenleyebilirsiniz.",
        "Araç güvenliği aşmaz: mevcut kullanıcı parolasını girmeniz gerekir. Dosyayı yalnızca yerel olarak açar ve üzerinde çalışabileceğiniz, korumasız bir kopya verir.",
      ]),
      sec("PDF parolası nasıl kaldırılır", [
        "Aracı açın, PDF'nizi seçin ve bildiğiniz parolayı girin.",
        "Dosya tarayıcıda şifresizleştirilir ve her sayfa, hemen indirebileceğiniz temiz ve açık bir PDF olarak oluşturulur. Açılan kopya sayfa görüntülerinden yapıldığı için seçilebilir metin ve form alanları korunmaz; metni düzenlemeniz gerekiyorsa orijinali saklayın.",
      ]),
      sec("Başlamadan önce gerekenler", [
        "Doğru kullanıcı parolasına ihtiyacınız var. Sahip kısıtlamaları bazen parolasız açmaya izin verebilir; ancak kilitli bir dosya yine de gönderenin paylaştığı parolayı ister.",
        "Parola unutulduysa araç onu tahmin edemez veya geri getiremez; gönderenden parolayı ya da korumasız orijinal dosyayı isteyin. Yeni bir parola oluşturmak için [password-generator:parola oluşturucu] saniyeler içinde güçlü rastgele anahtarlar üretir.",
      ]),
      sec("Yerel açmanın gizliliği", [
        "Gizli bir belgeyi yalnızca parolayı kaldırmak için uzak bir servise göndermek, gizlilik amacıyla çelişir.",
        "Burada şifre çözme cihazınızda yapılır: hesap yok, yükleme yok, filigran yok; Windows, macOS, Linux ve mobil tarayıcılarda aynı davranış söz konusudur. Sekmeyi kapatın; belgenizle ilgili hiçbir şey sunucularımızda saklanmaz.",
      ]),
      sec("Açma işlemi iş akışınıza ne zaman uyar", [
        "Parola korumalı birleştirilmiş dosya, [pdf-editor:düzenleme] yapmadan önce veya [pdf-redaction:karartma] ile hassas ayrıntıları kaldırmadan önce [unlock-pdf:PDF kilidini aç] ile yeniden açılabilir. Ardından dosyayı [pdf-metadata:meta verileri temizleme] ile düzenleyin veya e-posta için [compress-pdf:sıkıştırma] ile küçültün.",
        "Açılan kopya sayfa düzenini ve görünümünü korur; yazdırmak, paylaşmak ve arşivlemek kolaylaşır.",
      ]),
      sec("Yalnızca gereken kopyaları saklayın", [
        "Açılmış bir PDF ile çalışmak kolaydır, ancak iletilmesi de kolaydır. Özenle saklayın ve artık gerekmeyen eski kopyaları silin.",
        "Hassas belgeleri parola veya erişim bilgilerinden farklı bir kanaldan paylaşın; kayıt için korumalı orijinal dosyayı saklayın.",
      ]),
    ],
    [
      faq("PDF parolasına ihtiyacım var mı?", "Evet. Dosyayı şifresizleştirmek için mevcut kullanıcı parolasını girin; araç parolaları aşmaz veya tahmin etmez."),
      faq("Açılan PDF'te seçilebilir metin kalır mı?", "Hayır. Kopya sayfa görüntülerinden oluşturulur; metin ve form alanları seçilemez. Metni düzenlemeniz gerekiyorsa orijinali saklayın."),
      faq("Dosyam yükleniyor mu?", "Hayır. Şifre çözme ve görüntüleme tarayıcınızda yerel olarak yapılır; dosya ve parola cihazınızdan çıkmaz."),
      faq("Kilidini açmak ücretsiz mi?", "Evet. Hesap, filigran veya yükleme yoktur; araç masaüstü ve mobil cihazlarda modern her tarayıcıda çalışır."),
      faq("Parolasını unuttuğum bir PDF'i açabilir miyim?", "Hayır. Parola kurtarma burada mümkün değildir; belgeyi gönderen kişiden parolayı veya korumasız bir kopyayı isteyin."),
    ],
  ),
};

// One-time migration helper. Kept here so the rewrite data and the guard live
// together; the normal command is the read-only guard below.
if (process.argv.includes("--fix")) {
  let changed = 0;
  for (const file of walkJson(BLOG)) {
    if (file.slug === "unlock-pdf") continue; // replaced wholesale below
    const data = readJson(file.path);
    let dirty = false;
    const rewrite = (value) => {
      if (typeof value === "string") {
        if (!value.includes(OLD_TOKEN)) return value;
        const replacement = REWRITES[file.slug]?.[LOCALES.indexOf(file.locale)];
        if (!replacement) throw new Error(`No rewrite mapped for ${file.locale}/${file.slug}`);
        dirty = true;
        changed++;
        return replacement;
      }
      if (Array.isArray(value)) return value.map(rewrite);
      if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value)) value[key] = rewrite(child);
        return value;
      }
      return value;
    };
    const next = rewrite(data);
    if (dirty) writeJson(file.path, next);
  }

  const guidePath = join(GUIDES, "en", "check-file-tool-does-not-upload.json");
  const guideRaw = readFileSync(guidePath, "utf8");
  if (guideRaw.includes(OLD_TOKEN)) {
    writeFileSync(guidePath, guideRaw.replace(new RegExp("\\[" + OLD_TERMS[0] + ":[^\\]]+\\]", "g"), "[unlock-pdf:Unlock PDF]"), "utf8");
    changed++;
  }
  for (const locale of LOCALES) writeJson(join(BLOG, locale, "unlock-pdf.json"), ARTICLES[locale]);
  console.log(`Applied Unlock PDF rewrite: ${changed} cross-link(s), ${LOCALES.length} localized article(s).`);
}

// ── Guard ────────────────────────────────────────────────────────────────────
let failures = 0;
const fail = (message) => { console.error("  FAIL " + message); failures++; };
const ok = (message) => console.log("  ok   " + message);

const toolsSrc = readFileSync(join(ROOT, "src", "lib", "tools.ts"), "utf8");
const toolEntries = [...toolsSrc.matchAll(/slug:\s*"([^"]+)"[\s\S]*?category:\s*"([^"]+)"/g)];
const toolSlugs = new Set(toolEntries.map((m) => m[1]));
if (!toolSlugs.has("unlock-pdf")) fail("src/lib/tools.ts has no unlock-pdf tool slug");

const files = [...walkJson(BLOG), ...walkJson(GUIDES)];
let tokenCount = 0;
for (const file of files) {
  let data;
  try { data = readJson(file.path); }
  catch (err) { fail(`${file.locale}/${file.slug}: invalid JSON (${err.message})`); continue; }
  const strings = stringsIn(data);
  for (const text of strings) {
    if (OLD_NAME_RE.test(text)) fail(`${file.locale}/${file.slug}: old slug/name in "${text.slice(0, 100)}"`);
    if (ADD_PASSWORD_CLAIMS.some((re) => re.test(text))) {
      fail(`${file.locale}/${file.slug}: claim that the site adds encryption/password in "${text.slice(0, 100)}"`);
    }
    for (const match of text.matchAll(TOKEN_RE)) {
      tokenCount++;
      if (!toolSlugs.has(match[1])) fail(`${file.locale}/${file.slug}: token target "${match[1]}" is not a tool slug`);
      if (!match[2].trim()) fail(`${file.locale}/${file.slug}: token "${match[0]}" has empty anchor text`);
    }
  }
}

for (const locale of LOCALES) {
  const path = join(BLOG, locale, "unlock-pdf.json");
  if (!existsSync(path)) { fail(`${locale}: missing unlock-pdf.json`); continue; }
  let article;
  try { article = readJson(path); }
  catch (err) { fail(`${locale}/unlock-pdf: invalid JSON (${err.message})`); continue; }
  if (article.slug !== "unlock-pdf") fail(`${locale}/unlock-pdf: slug is "${article.slug}"`);
  for (const field of ["title", "description"]) {
    const value = String(article[field] || "");
    if (!value.trim()) fail(`${locale}/unlock-pdf: empty ${field}`);
    if (/encrypt|encrypted|encryption|verschlüssel|chiffr|encriptación|cifrado|шифрова|защитить паролем|şifrele|एन्क्रिप्शन|पासवर्ड से सुरक्षित|حماية PDF بكلمة مرور|إضافة كلمة مرور/i.test(value)) {
      fail(`${locale}/unlock-pdf: ${field} claims the tool adds/encrypts a password`);
    }
  }
  if (!Array.isArray(article.sections) || !Array.isArray(article.faqs)) fail(`${locale}/unlock-pdf: sections/faqs must be arrays`);
}
if (existsSync(join(BLOG, "en", OLD_TERMS[0] + ".json"))) fail("retired English article slug still exists");

const guideRaw = readFileSync(join(GUIDES, "en", "check-file-tool-does-not-upload.json"), "utf8");
if (OLD_NAME_RE.test(guideRaw)) fail("guide check-file-tool-does-not-upload.json still mentions the old name/slug");
if (!guideRaw.includes("[unlock-pdf:")) fail("guide check-file-tool-does-not-upload.json has no unlock-pdf link");

const pageRaw = readFileSync(join(ROOT, "app", "[locale]", "[category]", "[slug]", "page.tsx"), "utf8");
if (pageRaw.includes("GUIDE_LINK_EXCLUDED")) fail("tool page still defines/uses GUIDE_LINK_EXCLUDED");
if (!/const hasGuide = hasArticle\(locale, slug\);/.test(pageRaw)) fail("tool page no longer drives hasGuide from hasArticle(locale, slug)");

for (const rel of ["scripts/test-unlock-pdf.mjs", "src/lib/pdfEncrypt.mjs"]) {
  const src = readFileSync(join(ROOT, rel), "utf8");
  if (OLD_NAME_RE.test(src)) fail(`${rel} still mentions the old product name`);
}

if (failures > 0) {
  console.error(`\nBlog/guide link check failed: ${failures} failure(s).`);
  process.exit(1);
}
ok(`${files.length} blog/guide JSON files parsed, ${tokenCount} tool tokens resolve, ${LOCALES.length} unlock-pdf articles verified`);
console.log("Blog/guide link check passed.");
