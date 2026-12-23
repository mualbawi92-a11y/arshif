import React, { useState, useEffect, useRef } from 'react';
import {
  FileUp,
  FileText,
  CheckCircle,
  Trash2,
  Download,
  Printer,
  Eye,
  Send,
  AlertCircle,
  Type,
  Maximize2,
  RotateCcw,
  Sparkles,
  Sliders,
  Building2,
  Stamp,
} from 'lucide-react';
import jsPDF from 'jspdf';
import { BookTemplateForm, IssuedBook, SystemUser } from '../types';
import { ArchiveStorage } from '../services/storage';
import { renderPdfToImage } from '../services/pdfRenderer';
import { hasUnifiedPermission } from '../services/unifiedPermissions';

interface BookTemplateManagerProps {
  currentUser?: SystemUser;
  currentTemplate: BookTemplateForm | null;
  onRefresh: () => void;
  onProceedToArchiveWithTemplate?: () => void;
}

export const BookTemplateManager: React.FC<BookTemplateManagerProps> = ({
  currentUser,
  currentTemplate,
  onRefresh,
}) => {
  const canCreateBook = !currentUser || hasUnifiedPermission(currentUser, 'template', 'create');
  const canEditTemplate = !currentUser || hasUnifiedPermission(currentUser, 'template', 'edit');
  const canDeleteTemplate = !currentUser || hasUnifiedPermission(currentUser, 'template', 'delete');
  const canPrintBook = !currentUser || hasUnifiedPermission(currentUser, 'template', 'print');

  const [isUploading, setIsUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [confirmDeleteTemplate, setConfirmDeleteTemplate] = useState(false);
  const [confirmDeleteIssuedId, setConfirmDeleteIssuedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // حقول إصدار كتاب جديد اعتماداً على الفورمة
  const [issueNumber, setIssueNumber] = useState('118');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().split('T')[0]);
  const [recipient, setRecipient] = useState('الى/البنك المركزي العراقي');
  const [recipientDept, setRecipientDept] = useState('مديرية الرقابة على المؤسسات المالية غير المصرفية');
  const [recipientSection, setRecipientSection] = useState('قسم مراقبة شركات الصرافة');
  const [subject, setSubject] = useState('استفسار');
  const [greetingText, setGreetingText] = useState('تحية طيبة ...');
  const [body, setBody] = useState(
    'اشاره الى كتابنا المرقم (656) بتاريخ 2023/10/18 حولة الاعمام الصادر بالعدد (15/3/33) بتاريخ 2023/10/12 تم الطلب بفتح منفذ بيع للمسافرين في مطار النجف الاشرف و تم الحصول على الموافقة من الشعبة القانونية، لسلطة الطيران المدني وارسال كتاب الى مطار النجف الاشرف بتاريخ 2023/11/07 وبالعدد 2602 ونرجو التفضل بالاطلاع وبيان الرأي مع التقدير .'
  );
  const [closingText, setClosingText] = useState('مع جزيل الشكر والتقدير');
  const [signatoryTitle, setSignatoryTitle] = useState('معاون المدير المفوض');
  const [signatoryName, setSignatoryName] = useState('نهاد جلال فليح');
  const [showStamp, setShowStamp] = useState(true);

  // إعدادات الخطوط والأحجام المطابقة لكتب المطار والبنك المركزي العراقي
  // 'amiri' = الخط التقليدي المعتمد، والموضوع يستخدم Arial (برنامج نصي معقد لنص أساسي)
  const [fontFamily, setFontFamily] = useState<'amiri' | 'noto_naskh' | 'arial' | 'cairo' | 'almarai'>('amiri');
  const [subjectFontFamily, setSubjectFontFamily] = useState<'arial' | 'amiri' | 'noto_naskh' | 'cairo' | 'almarai'>('arial');
  const [fontSize, setFontSize] = useState<number>(14.5); // حجم خط نص الكتاب
  const [lineHeight, setLineHeight] = useState<number>(2.2); // تباعد الأسطر (مطابق لتباعد 2.2 في نماذج المطار)

  // إعدادات تموضع النص على الفورمة
  const [topMargin, setTopMargin] = useState<number>(190); // بالبكسل من أعلى الورقة (مباشرة تحت الترويسة والخط الأزرق)
  const [sideMargin, setSideMargin] = useState<number>(55); // بالبكسل من الجوانب

  const [issuedBooks, setIssuedBooks] = useState<IssuedBook[]>([]);
  const [activeSubTab, setActiveSubTab] = useState<'create' | 'template' | 'issued_list'>('create');
  const [previewingIssuedBook, setPreviewingIssuedBook] = useState<IssuedBook | null>(null);

  // Ref to the live document sheet container
  const letterSheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadIssued();
  }, []);

  const loadIssued = async () => {
    const list = await ArchiveStorage.getIssuedBooks();
    setIssuedBooks(list);
  };

  // تعيين الإعدادات المسبقة للأحجام
  const applyPreset = (preset: 'airport_official' | 'compact' | 'large') => {
    if (preset === 'airport_official') {
      setFontFamily('amiri');
      setFontSize(14.5);
      setLineHeight(2.2);
      setTopMargin(190);
      setSideMargin(55);
    } else if (preset === 'compact') {
      setFontFamily('amiri');
      setFontSize(13);
      setLineHeight(1.9);
      setTopMargin(180);
      setSideMargin(50);
    } else if (preset === 'large') {
      setFontFamily('amiri');
      setFontSize(16);
      setLineHeight(2.4);
      setTopMargin(195);
      setSideMargin(55);
    }
  };

  // خريطة الخطوط
  const getFontFamilyStyle = (font: string) => {
    switch (font) {
      case 'arial':
        return "Arial, 'Noto Sans Arabic', Tahoma, sans-serif";
      case 'amiri':
        return "'Amiri', 'Traditional Arabic', serif";
      case 'noto_naskh':
        return "'Noto Naskh Arabic', 'Simplified Arabic', serif";
      case 'cairo':
        return "'Cairo', sans-serif";
      case 'almarai':
        return "'Almarai', sans-serif";
      default:
        return "'Amiri', 'Traditional Arabic', serif";
    }
  };

  // رفع فورمة الـ PDF وتحويل صفحتها الأولى إلى صورة عالية الدقة للدمج
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEditTemplate && !canCreateBook) {
      setErrorMessage('ليس لديك صلاحية تعديل أو رفع فورمة الكتاب.');
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setErrorMessage('');

    const isPdf = file.name.toLowerCase().endsWith('.pdf');
    const isImage = file.type.startsWith('image/');

    if (!isPdf && !isImage) {
      setErrorMessage('يرجى اختيار ملف فورمة بصيغة PDF أو صورة (PNG/JPG)');
      setIsUploading(false);
      return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      const dataUrl = event.target?.result as string;
      let templateImgUrl = dataUrl;

      if (isPdf) {
        try {
          // تحويل صفحة الـ PDF الأولى إلى صورة مدمجة للعرض والطباعة
          templateImgUrl = await renderPdfToImage(dataUrl, 1);
        } catch (convErr: any) {
          console.warn('PDF to image renderer fallback:', convErr);
          // في حال تعذر التحويل المباشر في المتصفح نستخدم النموذج الافتراضي
          templateImgUrl = '/assets/letterhead_template.png';
        }
      }

      const template: BookTemplateForm = {
        id: 'template-' + Date.now(),
        name: file.name,
        pdfDataUrl: dataUrl,
        templateImageUrl: templateImgUrl,
        fileSize: file.size,
        uploadedAt: new Date().toISOString(),
      };

      await ArchiveStorage.saveTemplateForm(template);
      setIsUploading(false);
      setSuccessMessage('تم رفع واعتماد فورمة الكتاب بنجاح وتجهيزها للعرض والطباعة!');
      onRefresh();
      setTimeout(() => setSuccessMessage(''), 4000);
    };

    reader.onerror = () => {
      setErrorMessage('حدث خطأ أثناء قراءة ملف الفورمة');
      setIsUploading(false);
    };

    reader.readAsDataURL(file);
  };

  // استعادة فورمة شركة عطاء الغري الرسمية المعتمدة
  const handleRestoreOfficialAtaaTemplate = async () => {
    if (!canEditTemplate && !canCreateBook) {
      setErrorMessage('ليس لديك صلاحية استعادة فورمة الكتاب.');
      return;
    }
    await ArchiveStorage.saveTemplateForm(ArchiveStorage.DEFAULT_OFFICIAL_TEMPLATE);
    onRefresh();
    setSuccessMessage('تم تفعيل فورمة شركة عطاء الغري للصرافة مساهمة خاصة بنجاح!');
    setTimeout(() => setSuccessMessage(''), 4000);
  };

  const handleConfirmDeleteTemplate = async () => {
    if (!canDeleteTemplate) {
      setErrorMessage('ليس لديك صلاحية إزالة فورمة الكتاب.');
      return;
    }
    await ArchiveStorage.deleteTemplateForm();
    setConfirmDeleteTemplate(false);
    onRefresh();
  };

  // حفظ وإصدار كتاب جديد
  const handleIssueBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateBook) {
      setErrorMessage('ليس لديك صلاحية إصدار كتب رسمية.');
      return;
    }
    setErrorMessage('');

    if (!issueNumber.trim()) {
      setErrorMessage('يرجى إدخال رقم الكتاب');
      return;
    }
    if (!recipient.trim()) {
      setErrorMessage('يرجى إدخال الجهة الموجه إليها الكتاب');
      return;
    }
    if (!subject.trim()) {
      setErrorMessage('يرجى إدخال موضوع الكتاب');
      return;
    }
    if (!body.trim()) {
      setErrorMessage('يرجى إدخال نص ومضمون الكتاب');
      return;
    }

    const newIssued: IssuedBook = {
      id: 'issue-' + Date.now(),
      bookNumber: issueNumber.trim(),
      bookDate: issueDate.trim(),
      recipient: recipient.trim(),
      recipientDept: recipientDept.trim(),
      recipientSection: recipientSection.trim(),
      subject: subject.trim(),
      greetingText: greetingText.trim(),
      body: body.trim(),
      closingText: closingText.trim(),
      signatoryTitle: signatoryTitle.trim(),
      signatoryName: signatoryName.trim(),
      showStamp,
      fontFamily,
      subjectFontFamily,
      fontSize,
      lineHeight,
      topMargin,
      sideMargin,
      issuedAt: new Date().toISOString(),
    };

    await ArchiveStorage.addIssuedBook(newIssued);
    loadIssued();

    setPreviewingIssuedBook(newIssued);
    setSuccessMessage(`تم إصدار الكتاب رقم (${newIssued.bookNumber}) بنجاح.`);
    setTimeout(() => setSuccessMessage(''), 4000);
  };

  const handleConfirmDeleteIssued = async (id: string) => {
    if (!canDeleteTemplate) {
      setErrorMessage('ليس لديك صلاحية حذف الكتب الصادرة.');
      return;
    }
    await ArchiveStorage.deleteIssuedBook(id);
    setConfirmDeleteIssuedId(null);
    loadIssued();
  };

  // تنزيل كـ PDF رسمي مدمج مع الفورمة المعتمدة
  const handleDownloadIssuedPDF = (book: IssuedBook) => {
    if (!canPrintBook) {
      setErrorMessage('ليس لديك صلاحية طباعة أو تنزيل الكتب الرسمية.');
      return;
    }
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'pt',
      format: 'a4',
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    // 1. رسم خلفية الفورمة المعتمدة
    const bgUrl = currentTemplate?.templateImageUrl || '/assets/letterhead_template.png';
    try {
      pdf.addImage(bgUrl, 'PNG', 0, 0, pageWidth, pageHeight, undefined, 'FAST');
    } catch (e) {
      console.warn('PDF template background error:', e);
    }

    // 2. طباعة نصوص الكتاب فوق الفورمة
    pdf.setFont('Amiri', 'normal');
    pdf.setTextColor(15, 23, 42);

    // رقم وتاريخ الكتاب أعلى اليمين
    pdf.setFontSize(12);
    pdf.text(`Book No: ${book.bookNumber}`, pageWidth - 140, 75);
    pdf.text(`Date: ${book.bookDate}`, pageWidth - 140, 92);

    // إلى والجهة
    pdf.setFontSize(14);
    pdf.text(`To: ${book.recipient}`, pageWidth / 2, 160, { align: 'center' });
    if (book.recipientDept) {
      pdf.setFontSize(13);
      pdf.text(book.recipientDept, pageWidth / 2, 178, { align: 'center' });
    }
    if (book.recipientSection) {
      pdf.setFontSize(13);
      pdf.text(book.recipientSection, pageWidth / 2, 196, { align: 'center' });
    }

    // الموضوع
    pdf.setFontSize(13);
    pdf.text(`Subject: ${book.subject}`, pageWidth / 2, 222, { align: 'center' });

    // نص الكتاب
    pdf.setFontSize(11);
    const splitBody = pdf.splitTextToSize(book.body, pageWidth - 120);
    pdf.text(splitBody, 60, 260);

    // الخاتمة
    pdf.setFontSize(12);
    pdf.text(book.closingText || 'مع جزيل الشكر والتقدير', pageWidth / 2, pageHeight - 160, { align: 'center' });

    // التوقيع
    pdf.text(book.signatoryTitle || 'معاون المدير المفوض', 120, pageHeight - 120, { align: 'center' });
    pdf.text(book.signatoryName || 'نهاد جلال فليح', 120, pageHeight - 100, { align: 'center' });

    pdf.save(`كتاب_صادر_${book.bookNumber}.pdf`);
  };

  // استرجاع رابط خلفية الفورمة المعتمدة
  const templateBgImage = currentTemplate?.templateImageUrl || '/assets/letterhead_template.png';

  return (
    <div className="space-y-5 w-full max-w-[1220px] mx-auto text-right print:max-w-none print:space-y-0">
      {/* Header */}
      <div className="no-print p-5 rounded-2xl bg-[#142238] border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-amber-400" />
            <span>إصدار كتاب على الفورمة الرسمية</span>
          </h2>
        </div>

        {/* Sub tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-[#0a121e] rounded-xl border border-slate-800 text-xs shrink-0">
          <button
            type="button"
            onClick={() => setActiveSubTab('create')}
            className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${
              activeSubTab === 'create'
                ? 'bg-amber-500 text-slate-950 shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>كتابة وإصدار كتاب</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('template')}
            className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${
              activeSubTab === 'template'
                ? 'bg-amber-500 text-slate-950 shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>فورمة PDF المعتمدة</span>
            {currentTemplate && <span className="w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-emerald-500/30" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('issued_list')}
            className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 ${
              activeSubTab === 'issued_list'
                ? 'bg-amber-500 text-slate-950 shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <CheckCircle className="w-3.5 h-3.5" />
            <span>سجل الصادر ({issuedBooks.length})</span>
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="no-print p-3.5 rounded-xl bg-rose-950/80 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div className="no-print p-3.5 rounded-xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* 1. كتابة وإصدار كتاب مع المعاينة المباشرة بنفس أنواع وأحجام الخطوط */}
      {activeSubTab === 'create' && (
        <div className={`space-y-6 ${previewingIssuedBook ? 'no-print' : ''}`}>
          {/* شريط الإعدادات المسبقة للأحجام والخطوط */}
          <div className="no-print p-4 rounded-2xl bg-[#142238] border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span className="font-bold text-slate-200">الإعدادات السريعة للخطوط والأحجام:</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => applyPreset('airport_official')}
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 font-bold transition flex items-center gap-1.5"
              >
                <span>⭐ مطابق لكتب المطار والبنك المركزي (14.5pt)</span>
              </button>

              <button
                type="button"
                onClick={() => applyPreset('large')}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition font-medium"
              >
                خط كبير للمخاطبات العاجلة (16pt)
              </button>

              <button
                type="button"
                onClick={() => applyPreset('compact')}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition font-medium"
              >
                خط مدمج للكتب الطويلة (13pt)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start print:block">
            {/* مدخلات الكتاب وإعدادات الخط (Left 5 cols) */}
            <div className="no-print lg:col-span-5 space-y-4">
              <div className="p-5 rounded-2xl bg-[#142238] border border-slate-800 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h3 className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                    <FileText className="w-4 h-4" />
                    <span>بيانات الكتاب والمخاطبة:</span>
                  </h3>
                  <span className="text-[11px] text-slate-400">تحديث مباشر في المعاينة</span>
                </div>

                <form onSubmit={handleIssueBook} className="space-y-3.5">
                  {/* رقم وتاريخ الكتاب */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1 font-bold">
                        رقم الكتاب (الـعـــــدد):
                      </label>
                      <input
                        type="text"
                        required
                        value={issueNumber}
                        onChange={(e) => setIssueNumber(e.target.value)}
                        placeholder="مثال: 118"
                        className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500 font-mono font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-slate-300 mb-1 font-bold">
                        تاريخ الإصدار (الـتــــاريـخ):
                      </label>
                      <input
                        type="date"
                        required
                        value={issueDate}
                        onChange={(e) => setIssueDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500 font-mono"
                      />
                    </div>
                  </div>

                  {/* إلى / الجهة المعنية (سطر رئيسي) */}
                  <div>
                    <label className="block text-xs text-slate-300 mb-1 font-bold">
                      إلى / الجهة الموجه إليها (العنوان الرئيسي):
                    </label>
                    <input
                      type="text"
                      required
                      value={recipient}
                      onChange={(e) => setRecipient(e.target.value)}
                      placeholder="مثال: الى/البنك المركزي العراقي أو الى/ سلطة الطيران المدني"
                      className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500 font-bold"
                    />
                  </div>

                  {/* تفاصيل الجهة (المديرية والقسم كما في كتب البنك المركزي) */}
                  <div className="p-3 bg-[#0a121e] rounded-xl border border-slate-800/80 space-y-2">
                    <span className="text-[11px] font-bold text-amber-400 block">
                      تفاصيل إضافية للجهة (اختياري - كما في كتب البنك المركزي ومطار النجف):
                    </span>
                    <div className="grid grid-cols-1 gap-2">
                      <input
                        type="text"
                        value={recipientDept}
                        onChange={(e) => setRecipientDept(e.target.value)}
                        placeholder="المديرية: مديرية الرقابة على المؤسسات المالية غير المصرفية"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#142238] border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                      />
                      <input
                        type="text"
                        value={recipientSection}
                        onChange={(e) => setRecipientSection(e.target.value)}
                        placeholder="القسم: قسم مراقبة شركات الصرافة"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#142238] border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>

                  {/* الموضوع */}
                  <div>
                    <label className="block text-xs text-slate-300 mb-1 font-bold">الموضوع (م/):</label>
                    <div className="flex items-center gap-1">
                      <span className="px-2.5 py-2 rounded-xl bg-slate-800 text-amber-400 font-bold text-xs">
                        م /
                      </span>
                      <input
                        type="text"
                        required
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="مثال: استفسار أو تأكيد أو فتح فرع..."
                        className="flex-1 px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500 font-bold"
                      />
                    </div>
                  </div>

                  {/* التحية */}
                  <div>
                    <label className="block text-xs text-slate-300 mb-1 font-bold">التحية الافتتاحية:</label>
                    <input
                      type="text"
                      value={greetingText}
                      onChange={(e) => setGreetingText(e.target.value)}
                      placeholder="تحية طيبة ..."
                      className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500 font-bold"
                    />
                  </div>

                  {/* نص الكتاب */}
                  <div>
                    <label className="block text-xs text-slate-300 mb-1 font-bold">نص ومضمون الكتاب:</label>
                    <textarea
                      rows={6}
                      required
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      placeholder="اكتب مضمون الكتاب هنا، وسيتم تنسيقه تلقائياً بالخط والمقاس الرسمي..."
                      className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500 leading-relaxed font-sans"
                    />
                  </div>

                  {/* الخاتمة والتوقيع */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1 font-bold">الخاتمة:</label>
                      <input
                        type="text"
                        value={closingText}
                        onChange={(e) => setClosingText(e.target.value)}
                        placeholder="مع جزيل الشكر والتقدير"
                        className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-slate-300 mb-1 font-bold">صفة الموقع:</label>
                      <input
                        type="text"
                        value={signatoryTitle}
                        onChange={(e) => setSignatoryTitle(e.target.value)}
                        placeholder="معاون المدير المفوض"
                        className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500 font-bold"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 items-center">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1 font-bold">اسم الموقع:</label>
                      <input
                        type="text"
                        value={signatoryName}
                        onChange={(e) => setSignatoryName(e.target.value)}
                        placeholder="نهاد جلال فليح"
                        className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500 font-bold"
                      />
                    </div>

                    <div className="pt-5">
                      <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-200">
                        <input
                          type="checkbox"
                          checked={showStamp}
                          onChange={(e) => setShowStamp(e.target.checked)}
                          className="w-4 h-4 rounded text-amber-500 accent-amber-500 bg-slate-900 border-slate-700"
                        />
                        <span className="font-bold flex items-center gap-1">
                          <Stamp className="w-3.5 h-3.5 text-amber-400" />
                          <span>إظهار التوقيع والختم</span>
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* إعدادات نوع الخط وحجمه وتباعده (Matching User's PDF) */}
                  <div className="p-4 bg-[#0a121e] rounded-xl border border-slate-800 space-y-3.5 text-xs">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <span className="font-bold text-amber-400 flex items-center gap-1.5">
                        <Type className="w-3.5 h-3.5" />
                        <span>أنواع الخطوط والأحجام الدقيقة:</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => applyPreset('airport_official')}
                        className="text-[11px] text-amber-300 hover:underline flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>إعادة ضبط القياسي</span>
                      </button>
                    </div>

                    {/* اختيار نوع خط الموضوع */}
                    <div>
                      <label className="block text-xs text-slate-300 mb-1 font-bold">
                        نوع خط الموضوع (م/):
                      </label>
                      <select
                        value={subjectFontFamily}
                        onChange={(e) => setSubjectFontFamily(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-xl bg-[#142238] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500 font-bold"
                      >
                        <option value="arial">
                          Arial (برنامج نصي معقد لنص أساسي) - المعتمد للموضوع
                        </option>
                        <option value="amiri">الخط الرسمي المعتمد (Amiri / Traditional Arabic)</option>
                        <option value="noto_naskh">خط النسخ الحكومي (Noto Naskh Arabic)</option>
                        <option value="cairo">خط القاهرة (Cairo)</option>
                        <option value="almarai">خط المراعي (Almarai)</option>
                      </select>
                    </div>

                    {/* اختيار نوع الخط */}
                    <div>
                      <label className="block text-xs text-slate-300 mb-1 font-bold">نوع خط نص الكتاب:</label>
                      <select
                        value={fontFamily}
                        onChange={(e) => setFontFamily(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-xl bg-[#142238] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500 font-bold"
                      >
                        <option value="amiri">
                          الخط الرسمي المعتمد (Amiri / Traditional Arabic) - مطابق للكتب المرفوعة
                        </option>
                        <option value="arial">
                          Arial (برنامج نصي معقد لنص أساسي)
                        </option>
                        <option value="noto_naskh">
                          خط النسخ الحكومي (Noto Naskh Arabic / Simplified Arabic)
                        </option>
                        <option value="cairo">خط القاهرة الهندسي المعاصر (Cairo)</option>
                        <option value="almarai">خط المراعي الواضح (Almarai)</option>
                      </select>
                    </div>

                    {/* حجم نص الكتاب */}
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
                        <span>حجم نص الكتاب:</span>
                        <span className="font-mono text-amber-400 font-bold">{fontSize} pt</span>
                      </div>
                      <input
                        type="range"
                        min={12}
                        max={19}
                        step={0.5}
                        value={fontSize}
                        onChange={(e) => setFontSize(Number(e.target.value))}
                        className="w-full accent-amber-500 cursor-pointer"
                      />
                      <div className="flex justify-between text-[10px] text-slate-500 mt-0.5">
                        <span>12pt (صغير)</span>
                        <span className="text-amber-400 font-bold">14.5pt (القياسي المعتمد)</span>
                        <span>19pt (كبير)</span>
                      </div>
                    </div>

                    {/* تباعد الأسطر */}
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
                        <span>تباعد أسطر الكتاب (Line Spacing):</span>
                        <span className="font-mono text-amber-400 font-bold">{lineHeight}</span>
                      </div>
                      <input
                        type="range"
                        min={1.6}
                        max={2.6}
                        step={0.1}
                        value={lineHeight}
                        onChange={(e) => setLineHeight(Number(e.target.value))}
                        className="w-full accent-amber-500 cursor-pointer"
                      />
                      <div className="flex justify-between text-[10px] text-slate-500 mt-0.5">
                        <span>1.6 (ضيق)</span>
                        <span className="text-amber-400 font-bold">2.2 (مطابق لكتب المطار)</span>
                        <span>2.6 (واسع)</span>
                      </div>
                    </div>

                    {/* الهوامش */}
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                          <span>الهامش العلوي:</span>
                          <span className="font-mono text-amber-400">{topMargin}px</span>
                        </div>
                        <input
                          type="range"
                          min={140}
                          max={260}
                          value={topMargin}
                          onChange={(e) => setTopMargin(Number(e.target.value))}
                          className="w-full accent-amber-500 cursor-pointer"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
                          <span>الهامش الجانبي:</span>
                          <span className="font-mono text-amber-400">{sideMargin}px</span>
                        </div>
                        <input
                          type="range"
                          min={30}
                          max={90}
                          value={sideMargin}
                          onChange={(e) => setSideMargin(Number(e.target.value))}
                          className="w-full accent-amber-500 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>

                  {canCreateBook && (
                    <div className="pt-2">
                      <button
                        type="submit"
                        className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 text-slate-950 font-black text-xs transition shadow-lg flex items-center justify-center gap-2"
                      >
                        <Send className="w-4 h-4" />
                        <span>حفظ وإصدار الكتاب الرسمي</span>
                      </button>
                    </div>
                  )}
                </form>
              </div>
            </div>

            {/* المعاينة الحية المباشرة 1:1 فوق الفورمة المعتمدة (Right 7 cols) */}
            <div className="lg:col-span-7 space-y-3 print:space-y-0">
              <div className="no-print p-3 bg-[#142238] rounded-2xl border border-slate-800 flex items-center justify-between text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-amber-400" />
                  <span className="font-bold text-white">المعاينة الحية للكتاب فوق الفورمة الأصلية:</span>
                </div>
                <div className="flex items-center gap-2">
                  {canPrintBook && (
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] flex items-center gap-1.5 transition"
                      title="طباعة عبر طابعة الحاسوب"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>طباعة</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const el = letterSheetRef.current;
                      if (el) {
                        el.scrollIntoView({ behavior: 'smooth' });
                      }
                    }}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                    title="تكبير"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* ورقة الكتاب الرسمية المعروضة A4 Sheet Container */}
              <div
                ref={letterSheetRef}
                className="paper-sheet print-page relative bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-300 overflow-hidden w-full aspect-[1/1.414] select-text"
                style={{
                  backgroundImage: `url("${templateBgImage}")`,
                  backgroundSize: '100% 100%',
                  backgroundRepeat: 'no-repeat',
                  fontFamily: getFontFamilyStyle(fontFamily),
                }}
              >
                {/* طبقة رقم وتاريخ الكتاب في أعلى اليمين تحت خط الترويسة الأزرق (مطابق لكتب المطار والبنك المركزي) */}
                <div
                  className="absolute right-9 text-right font-bold text-slate-900 space-y-1 select-text"
                  style={{
                    top: '82px',
                    fontFamily: getFontFamilyStyle(fontFamily),
                    fontSize: '13px',
                  }}
                >
                  <div className="flex items-center gap-1.5 justify-end">
                    <span className="font-mono">{issueNumber || '118'}</span>
                    <span>:الـعـــــدد</span>
                  </div>
                  <div className="flex items-center gap-1.5 justify-end">
                    <span className="font-mono">{issueDate.replace(/-/g, '/')}</span>
                    <span>:الـتــــاريـخ</span>
                  </div>
                </div>

                {/* المحتوى المطبوع فوق الفورمة بالمسافات والأحجام الدقيقة */}
                <div
                  className="absolute inset-x-0 bottom-12 flex flex-col justify-between"
                  style={{
                    top: `${topMargin}px`,
                    paddingLeft: `${sideMargin}px`,
                    paddingRight: `${sideMargin}px`,
                  }}
                >
                  <div className="space-y-3.5 text-right">
                    {/* إلى / الجهة المعنية (Centered & Bold - 17pt) */}
                    <div className="text-center space-y-1">
                      <div
                        className="font-bold text-slate-900"
                        style={{
                          fontSize: `${fontSize + 3}px`,
                          lineHeight: '1.4',
                        }}
                      >
                        {recipient || 'الى/البنك المركزي العراقي'}
                      </div>

                      {recipientDept && (
                        <div
                          className="font-bold text-slate-900"
                          style={{
                            fontSize: `${fontSize + 1.5}px`,
                            lineHeight: '1.4',
                          }}
                        >
                          {recipientDept}
                        </div>
                      )}

                      {recipientSection && (
                        <div
                          className="font-bold text-slate-900"
                          style={{
                            fontSize: `${fontSize + 1.5}px`,
                            lineHeight: '1.4',
                          }}
                        >
                          {recipientSection}
                        </div>
                      )}
                    </div>

                    {/* الموضوع (م/ ...) Arial (برنامج نصي معقد لنص أساسي) */}
                    <div
                      className="font-bold text-slate-900 text-center pt-1"
                      style={{
                        fontSize: `${fontSize + 2}px`,
                        fontFamily: getFontFamilyStyle(subjectFontFamily),
                      }}
                    >
                      م/ {subject || 'استفسار'}
                    </div>

                    {/* التحية (تحية طيبة ...) Right Aligned - 15pt */}
                    <div
                      className="font-bold text-slate-900 pt-1"
                      style={{
                        fontSize: `${fontSize + 0.5}px`,
                      }}
                    >
                      {greetingText || 'تحية طيبة ...'}
                    </div>

                    {/* نص ومضمون الكتاب - Justified, First-Line Indented, Leading 2.2 */}
                    <div
                      className="text-slate-900 text-justify whitespace-pre-wrap"
                      style={{
                        fontSize: `${fontSize}px`,
                        lineHeight: `${lineHeight}`,
                        textIndent: '2rem',
                      }}
                    >
                      {body}
                    </div>

                    {/* الخاتمة (مع جزيل الشكر والتقدير) Centered - 15pt */}
                    <div
                      className="font-bold text-slate-900 text-center pt-4"
                      style={{
                        fontSize: `${fontSize + 1}px`,
                      }}
                    >
                      {closingText || 'مع جزيل الشكر والتقدير'}
                    </div>
                  </div>

                  {/* جهة التوقيع والختم (الموقع أسفل الكتاب) */}
                  <div className="pt-6 flex items-end justify-between">
                    <div className="text-[10px] text-slate-400 font-mono">
                      صادر رسمي بالنظام · {issueDate}
                    </div>

                    <div className="relative text-center space-y-1 min-w-[200px] pl-4">
                      {/* الختم والتوقيع إن كان مفعلاً */}
                      {showStamp && (
                        <div className="absolute -top-10 left-1/2 -translate-x-1/2 pointer-events-none opacity-85">
                          <img
                            src="/assets/aistudio/ataa_stamp.png"
                            alt="ختم وتوقيع شركة عطاء الغري"
                            className="w-24 h-auto object-contain mix-blend-multiply"
                            onError={(e) => {
                              // إذا لم تتوفر الصورة يخفيها بهدوء
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                        </div>
                      )}

                      <div
                        className="font-bold text-slate-900"
                        style={{
                          fontSize: `${fontSize + 2}px`,
                          letterSpacing: '0.05em',
                        }}
                      >
                        {signatoryTitle || 'معاون المدير المفوض'}
                      </div>

                      <div
                        className="font-bold text-slate-900"
                        style={{
                          fontSize: `${fontSize + 2}px`,
                          letterSpacing: '0.05em',
                        }}
                      >
                        {signatoryName || 'نهاد جلال فليح'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. استعراض وإدارة فورمة الـ PDF المعتمدة */}
      {activeSubTab === 'template' && (
        <div className="space-y-6">
          <div className="p-6 rounded-2xl bg-[#142238] border border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <FileUp className="w-4 h-4 text-amber-400" />
                  <span>فورمة الكتاب PDF الرسمية المعتمدة:</span>
                </h3>
                <span className="text-xs text-slate-400 mt-0.5 block">
                  يتم المحافظة على تصميم وشكل الفورمة الأصلية التي ترفعها، وتظهر خلفية كاملة لجميع الكتب المصدرة
                </span>
              </div>

              {(canEditTemplate || canCreateBook) && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRestoreOfficialAtaaTemplate}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-xs transition flex items-center gap-1.5 border border-slate-700"
                  >
                    <Building2 className="w-4 h-4" />
                    <span>فورمة شركة عطاء الغري (كتب المطار)</span>
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,application/pdf,image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition flex items-center gap-2 shadow"
                  >
                    <FileUp className="w-4 h-4" />
                    <span>رفع فورمة جديدة (PDF أو صورة)</span>
                  </button>
                </div>
              )}
            </div>

            {isUploading && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-300 font-medium flex items-center gap-2">
                <div className="w-3.5 h-3.5 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
                <span>جاري قراءة ومعالجة فورمة الـ PDF وتجهيزها للطباعة المباشرة...</span>
              </div>
            )}
          </div>

          {currentTemplate ? (
            <div className="rounded-2xl bg-[#142238] border border-slate-800 overflow-hidden shadow-xl space-y-4">
              <div className="p-4 bg-[#0e192a] border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400" />
                  <span className="text-xs font-bold text-white font-mono">{currentTemplate.name}</span>
                </div>

                {canDeleteTemplate && (
                  <div className="flex items-center gap-2">
                    {confirmDeleteTemplate ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleConfirmDeleteTemplate()}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                        >
                          تأكيد الإزالة
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTemplate(false)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 text-[11px] font-bold"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTemplate(true)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-400 hover:text-white transition"
                        title="إزالة الفورمة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="p-4 flex items-center justify-center bg-slate-950">
                <img
                  src={templateBgImage}
                  alt="معاينة فورمة الكتاب PDF الأصلية المعتمدة"
                  className="max-h-[600px] w-auto rounded-lg shadow-xl border border-slate-700 object-contain bg-white"
                />
              </div>
            </div>
          ) : (
            <div className="p-12 text-center rounded-2xl bg-[#142238] border border-dashed border-slate-800 text-slate-400 space-y-3">
              <FileText className="w-10 h-10 mx-auto text-slate-600 opacity-50" />
              <p className="text-xs font-bold text-slate-200">فورمة شركة عطاء الغري مفعلة تلقائياً</p>
              <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                يمكنك الضغط على «رفع فورمة جديدة» لرفع أي نموذج PDF آخر وسيقوم النظام باعتماده فوراً.
              </p>
            </div>
          )}
        </div>
      )}

      {/* 3. سجل الكتب الصادرة المنشأة مع المعاينة والطباعة والتنزيل */}
      {activeSubTab === 'issued_list' && (
        <div className={`rounded-2xl bg-[#142238] border border-slate-800 overflow-hidden shadow-xl ${previewingIssuedBook ? 'no-print' : ''}`}>
          <div className="p-4 bg-[#0e192a] border-b border-slate-800 flex items-center justify-between">
            <span className="text-xs font-bold text-white">سجل الكتب والمخاطبات الصادرة:</span>
            <span className="text-xs font-mono font-bold text-amber-400">
              {issuedBooks.length} كتب صادرة
            </span>
          </div>

          {issuedBooks.length === 0 ? (
            <div className="p-12 text-center text-slate-400 space-y-2">
              <FileText className="w-10 h-10 mx-auto text-slate-600 opacity-50 mb-1" />
              <p className="text-xs font-medium text-slate-300">لا توجد كتب صادرة مسجلة بعد</p>
              <p className="text-[11px] text-slate-500">
                قم بتعبئة بيانات الكتاب في تبويب «كتابة وإصدار كتاب» لمعاينته وإصداره على الفورمة.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#0a121e] text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-4">رقم الكتاب</th>
                    <th className="py-3 px-4">تاريخ الإصدار</th>
                    <th className="py-3 px-4">إلى الجهة</th>
                    <th className="py-3 px-4">الموضوع</th>
                    <th className="py-3 px-4 text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 text-slate-200">
                  {issuedBooks.map((book) => (
                    <tr key={book.id} className="hover:bg-slate-800/40 transition">
                      <td className="py-3 px-4 font-mono font-bold text-amber-400">
                        {book.bookNumber}
                      </td>

                      <td className="py-3 px-4 font-mono text-slate-400 whitespace-nowrap">
                        {book.bookDate}
                      </td>

                      <td className="py-3 px-4 text-white font-medium max-w-[150px] truncate">
                        {book.recipient}
                      </td>

                      <td className="py-3 px-4 font-bold text-slate-200 max-w-[200px] truncate">
                        {book.subject}
                      </td>

                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          {/* زر معاينة الكتاب على الفورمة المعتمدة */}
                          <button
                            type="button"
                            onClick={() => setPreviewingIssuedBook(book)}
                            className="px-2.5 py-1 rounded-lg bg-[#1b3a4b] text-amber-200 border border-amber-400/30 text-[11px] font-bold hover:bg-[#142238] transition flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5 text-amber-300" />
                            <span>معاينة على الفورمة</span>
                          </button>

                          {canPrintBook && (
                            <>
                              {/* زر طباعة الكتاب مباشرة على الفورمة الرسمية */}
                              <button
                                type="button"
                                onClick={() => {
                                  setPreviewingIssuedBook(book);
                                  setTimeout(() => window.print(), 180);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[11px] font-bold hover:bg-amber-500/30 transition flex items-center gap-1"
                                title="طباعة الكتاب على الفورمة الرسمية"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>طباعة</span>
                              </button>

                              {/* زر تنزيل PDF رسمي مدمج بالفورمة */}
                              <button
                                type="button"
                                onClick={() => handleDownloadIssuedPDF(book)}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
                                title="تنزيل كـ PDF رسمي"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}

                          {canDeleteTemplate && (confirmDeleteIssuedId === book.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleConfirmDeleteIssued(book.id)}
                                className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold"
                              >
                                تأكيد
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteIssuedId(null)}
                                className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[10px] font-bold"
                              >
                                إلغاء
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteIssuedId(book.id)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-400 hover:text-white transition"
                              title="حذف"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* نافذة معاينة وطباعة الكتاب فوق فورمة الـ PDF المعتمدة بكامل الدقة */}
      {previewingIssuedBook && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm overflow-y-auto print-modal-reset">
          <div className="w-full max-w-3xl rounded-2xl bg-white text-slate-900 border border-slate-300 shadow-2xl overflow-hidden flex flex-col max-h-[95vh] print-modal-reset">
            <div className="p-4 bg-slate-100 border-b border-slate-200 flex items-center justify-between no-print shrink-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-800 text-xs">
                  معاينة الكتاب الصادر رقم ({previewingIssuedBook.bookNumber}) مطبوعاً على الفورمة الرسمية
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold font-mono">
                  {previewingIssuedBook.fontFamily || 'amiri'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {canPrintBook && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleDownloadIssuedPDF(previewingIssuedBook)}
                      className="px-3 py-1.5 rounded-lg bg-[#1b3a4b] hover:bg-[#142238] text-white font-bold text-xs flex items-center gap-1.5 shadow border border-amber-400/30"
                    >
                      <Download className="w-3.5 h-3.5 text-amber-300" />
                      <span>تنزيل كـ PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>طباعة رسمية A4</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setPreviewingIssuedBook(null)}
                  className="p-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* ورقة الكتاب المطبوعة على الفورمة الرسمية */}
            <div className="flex-1 overflow-y-auto p-4 md:p-8 bg-slate-300/80 flex items-center justify-center print-modal-reset">
              <div
                className="paper-sheet print-page relative bg-white text-slate-900 shadow-2xl border border-slate-300 overflow-hidden w-full max-w-[650px] aspect-[1/1.414]"
                style={{
                  backgroundImage: `url("${templateBgImage}")`,
                  backgroundSize: '100% 100%',
                  backgroundRepeat: 'no-repeat',
                  fontFamily: getFontFamilyStyle(previewingIssuedBook.fontFamily || 'amiri'),
                }}
              >
                {/* رقم وتاريخ الكتاب أعلى اليمين */}
                <div
                  className="absolute right-9 text-right font-bold text-slate-900 space-y-1"
                  style={{
                    top: '82px',
                    fontFamily: getFontFamilyStyle(previewingIssuedBook.fontFamily || 'amiri'),
                    fontSize: '13px',
                  }}
                >
                  <div className="flex items-center gap-1.5 justify-end">
                    <span className="font-mono">{previewingIssuedBook.bookNumber}</span>
                    <span>:الـعـــــدد</span>
                  </div>
                  <div className="flex items-center gap-1.5 justify-end">
                    <span className="font-mono">{previewingIssuedBook.bookDate.replace(/-/g, '/')}</span>
                    <span>:الـتــــاريـخ</span>
                  </div>
                </div>

                {/* نص الكتاب فوق الفورمة */}
                <div
                  className="absolute inset-x-0 bottom-12 flex flex-col justify-between"
                  style={{
                    top: `${previewingIssuedBook.topMargin || 190}px`,
                    paddingLeft: `${previewingIssuedBook.sideMargin || 55}px`,
                    paddingRight: `${previewingIssuedBook.sideMargin || 55}px`,
                  }}
                >
                  <div className="space-y-3.5 text-right">
                    {/* إلى / الجهة المعنية */}
                    <div className="text-center space-y-1">
                      <div
                        className="font-bold text-slate-900"
                        style={{
                          fontSize: `${(previewingIssuedBook.fontSize || 14.5) + 3}px`,
                          lineHeight: '1.4',
                        }}
                      >
                        {previewingIssuedBook.recipient}
                      </div>

                      {previewingIssuedBook.recipientDept && (
                        <div
                          className="font-bold text-slate-900"
                          style={{
                            fontSize: `${(previewingIssuedBook.fontSize || 14.5) + 1.5}px`,
                            lineHeight: '1.4',
                          }}
                        >
                          {previewingIssuedBook.recipientDept}
                        </div>
                      )}

                      {previewingIssuedBook.recipientSection && (
                        <div
                          className="font-bold text-slate-900"
                          style={{
                            fontSize: `${(previewingIssuedBook.fontSize || 14.5) + 1.5}px`,
                            lineHeight: '1.4',
                          }}
                        >
                          {previewingIssuedBook.recipientSection}
                        </div>
                      )}
                    </div>

                    {/* الموضوع */}
                    <div
                      className="font-bold text-slate-900 text-center pt-1"
                      style={{
                        fontSize: `${(previewingIssuedBook.fontSize || 14.5) + 2}px`,
                        fontFamily: getFontFamilyStyle(previewingIssuedBook.subjectFontFamily || 'arial'),
                      }}
                    >
                      م/ {previewingIssuedBook.subject}
                    </div>

                    {/* التحية */}
                    <div
                      className="font-bold text-slate-900 pt-1"
                      style={{
                        fontSize: `${(previewingIssuedBook.fontSize || 14.5) + 0.5}px`,
                      }}
                    >
                      {previewingIssuedBook.greetingText || 'تحية طيبة ...'}
                    </div>

                    {/* نص الكتاب */}
                    <div
                      className="text-slate-900 text-justify whitespace-pre-wrap"
                      style={{
                        fontSize: `${previewingIssuedBook.fontSize || 14.5}px`,
                        lineHeight: `${previewingIssuedBook.lineHeight || 2.2}`,
                        textIndent: '2rem',
                      }}
                    >
                      {previewingIssuedBook.body}
                    </div>

                    {/* الخاتمة */}
                    <div
                      className="font-bold text-slate-900 text-center pt-4"
                      style={{
                        fontSize: `${(previewingIssuedBook.fontSize || 14.5) + 1}px`,
                      }}
                    >
                      {previewingIssuedBook.closingText || 'مع جزيل الشكر والتقدير'}
                    </div>
                  </div>

                  {/* التوقيع والختم */}
                  <div className="pt-6 flex items-end justify-between">
                    <div className="text-[10px] text-slate-400 font-mono">
                      صادر رسمي بالنظام · {previewingIssuedBook.bookDate}
                    </div>

                    <div className="relative text-center space-y-1 min-w-[200px] pl-4">
                      {previewingIssuedBook.showStamp !== false && (
                        <div className="absolute -top-10 left-1/2 -translate-x-1/2 pointer-events-none opacity-85">
                          <img
                            src="/assets/aistudio/ataa_stamp.png"
                            alt="ختم وتوقيع شركة عطاء الغري"
                            className="w-24 h-auto object-contain mix-blend-multiply"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                        </div>
                      )}

                      <div
                        className="font-bold text-slate-900"
                        style={{
                          fontSize: `${(previewingIssuedBook.fontSize || 14.5) + 2}px`,
                          letterSpacing: '0.05em',
                        }}
                      >
                        {previewingIssuedBook.signatoryTitle || 'معاون المدير المفوض'}
                      </div>

                      <div
                        className="font-bold text-slate-900"
                        style={{
                          fontSize: `${(previewingIssuedBook.fontSize || 14.5) + 2}px`,
                          letterSpacing: '0.05em',
                        }}
                      >
                        {previewingIssuedBook.signatoryName || 'نهاد جلال فليح'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
