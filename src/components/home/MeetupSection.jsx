import React, { useState } from 'react';
import { Calendar, Clock, MapPin, Sparkles, Send, CheckCircle2, Loader2, Users, CalendarCheck } from 'lucide-react';
import { useContent } from '../../context/ContentContext';

export default function MeetupSection() {
  const { upcomingEvent, siteConfig } = useContent();
  const [interestSubmitted, setInterestSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    contact: '',
  });

  const eventStatus = upcomingEvent.status || 'open';
  const isFull = eventStatus === 'full';
  const isCompleted = eventStatus === 'completed';
  const isRegistrationOpen = eventStatus === 'open';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isRegistrationOpen) return;
    if (!formData.name || !formData.contact) return;

       setIsSubmitting(true);
    setSubmitError('');

    const payload = {
      name: formData.name.trim(),
      contact: formData.contact.trim(),
      note: '',
      event: upcomingEvent.title,
      date: upcomingEvent.date,
      timestamp: new Date().toLocaleString('fa-IR'),
    };

    // 1. Save backup to browser localStorage
    try {
      const stored = JSON.parse(localStorage.getItem('dami_registrations') || '[]');
      stored.push(payload);
      localStorage.setItem('dami_registrations', JSON.stringify(stored));
    } catch (err) {
      // LocalStorage fallback
    }

    // 2. Send to Cloudflare Worker webhook (which forwards to Google Sheets + Telegram)
    const webhookUrl = (siteConfig.googleSheetScriptUrl || '').trim();
    const isValidHttpsUrl = webhookUrl.startsWith('https://');

    if (!isValidHttpsUrl) {
      console.error('Invalid webhook URL; expected https:// URL');
      setSubmitError('آدرس سرویس ثبت‌نام تنظیم نشده است.');
      setIsSubmitting(false);
      return;
    }

    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      setFormData({ name: '', contact: '' });
      setInterestSubmitted(true);
    } catch (err) {
      console.error('Submission error:', err);
      setSubmitError('ثبت اطلاعات با خطا مواجه شد. لطفاً دوباره تلاش کنید.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section id="meetup-section" className="py-16 bg-[#FAF7F0] border-t border-[#E7E3D8]/60">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        
        {/* Section Header - Exactly from form.jpg */}
        <div className="text-right space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-olive-700 text-white text-xs font-medium">
            <Sparkles size={12} />
            <span>{upcomingEvent.categoryBadge}</span>
          </div>

          <h2 className="text-3xl sm:text-4xl font-extrabold text-[#222D42] tracking-tight">
            {upcomingEvent.heading}
          </h2>

          <p className="text-sm sm:text-base text-[#5F6B7A] font-light max-w-2xl">
            {upcomingEvent.subheading}
          </p>
        </div>

        {/* Meetup Showcase Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          
          {/* Green Event Details Card - Matching right side of form.jpg */}
          <div className="lg:col-span-6 h-full bg-[#4A622E] text-white rounded-3xl p-8 sm:p-10 shadow-lg relative overflow-hidden flex flex-col justify-between min-h-[460px]">
            {/* Optional customizable background image */}
            {upcomingEvent.bgImage && (
              <img
                src={upcomingEvent.bgImage}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                style={{
                  opacity: Math.max(0, Math.min(100, Number(upcomingEvent.bgOpacity ?? 25))) / 100,
                }}
              />
            )}
            {/* Top Pattern Texture */}
            <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:16px_16px] opacity-5 pointer-events-none"></div>

            <div className="relative z-10 space-y-6">
              {/* Badge */}
              <div className="inline-flex items-center gap-1 px-3.5 py-1 rounded-full bg-[#E4D8BF] text-[#344722] text-xs font-semibold">
                <span>{upcomingEvent.badge}</span>
              </div>

              {/* Title & Subtitle */}
              <div>
                <h3 className="text-2xl sm:text-3xl font-bold text-white mb-2 leading-snug">
                  {upcomingEvent.title}
                </h3>
                <p className="text-xs sm:text-sm text-olive-100 font-light leading-relaxed">
                  {upcomingEvent.subtitle}
                </p>
              </div>

              {/* Meta Rows with Icons */}
              <div className="space-y-4 pt-2">
                <div className="flex items-center gap-3 text-sm text-white/95">
                  <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                    <Calendar size={16} className="text-olive-200" />
                  </div>
                  <span>{upcomingEvent.date}</span>
                </div>

                <div className="flex items-center gap-3 text-sm text-white/95">
                  <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                    <Clock size={16} className="text-olive-200" />
                  </div>
                  <span>{upcomingEvent.time}</span>
                </div>

                <div className="flex items-center gap-3 text-sm text-white/95">
                  <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                    <MapPin size={16} className="text-olive-200" />
                  </div>
                  <span>{upcomingEvent.location}</span>
                </div>
              </div>
            </div>

            {/* Bottom Note Container */}
            <div className="relative z-10 mt-8 p-4 rounded-2xl bg-black/55 border border-white/10 text-xs sm:text-sm text-olive-50 leading-relaxed font-light">
              {upcomingEvent.note}
            </div>

          </div>

          {/* Left Column: Hospitality & Registration Readiness Info */}
          <div className="lg:col-span-6 h-full bg-white/80 rounded-3xl border border-[#E7E3D8] p-8 sm:p-10 shadow-sm flex flex-col min-h-[460px]">
            <div className="flex items-center justify-between gap-2 mb-6">
              <h4 className="text-xl font-bold text-[#222D42]">
                حضور در این دورهمی
              </h4>
              {isFull ? (
                <span className="text-xs font-semibold px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  ظرفیت تکمیل شده
                </span>
              ) : isCompleted ? (
                <span className="text-xs font-semibold px-3 py-1 rounded-full bg-stone-100 text-stone-700 border border-stone-200">
                  برگزار شده
                </span>
              ) : (
                <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  ورود برای عموم علاقه‌مندان آزاد است
                </span>
              )}
            </div>

            {isFull ? (
              <div className="flex-1 flex items-center">
                <div className="w-full p-6 bg-amber-50/80 border border-amber-200 rounded-2xl text-center space-y-3 fade-in">
                  <Users size={36} className="text-amber-700 mx-auto" />
                  <h5 className="text-base font-bold text-amber-900">
                    ظرفیت این دورهمی تکمیل شده است
                  </h5>
                  <p className="text-xs text-amber-800/90 leading-relaxed">
                    در حال حاضر امکان ثبت‌نام جدید برای این قرار وجود ندارد. خوشحال می‌شویم در دورهمی‌های بعدی همراه ما باشید.
                  </p>
                </div>
              </div>
            ) : isCompleted ? (
              <div className="flex-1 flex items-center">
                <div className="w-full p-6 bg-stone-50 border border-stone-200 rounded-2xl text-center space-y-3 fade-in">
                  <CalendarCheck size={36} className="text-stone-600 mx-auto" />
                  <h5 className="text-base font-bold text-stone-800">
                    این دورهمی برگزار شده است
                  </h5>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    مهلت ثبت‌نام برای این رویداد به پایان رسیده است. ممنون از همراهی شما و به امید دیدار در قرارهای آینده.
                  </p>
                </div>
              </div>
            ) : interestSubmitted ? (
              <div className="flex-1 flex items-center">
                <div className="w-full p-6 bg-olive-50 border border-olive-200 rounded-2xl text-center space-y-3 fade-in">
                  <CheckCircle2 size={36} className="text-olive-700 mx-auto" />
                  <h5 className="text-base font-bold text-olive-900">
                    مشتاقانه منتظر دیدارتان در {upcomingEvent.location} هستیم!
                  </h5>
                  <p className="text-xs text-olive-800 leading-relaxed">
                    حضور شما با موفقیت ثبت شد. {upcomingEvent.date} با یک فنجان شعر پذیرای شما خواهیم بود.
                  </p>
                  <button
                    onClick={() => setInterestSubmitted(false)}
                    className="text-xs text-olive-700 underline font-medium mt-2"
                  >
                    ثبت حضور جدید
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex-1 flex flex-col">
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-navy-800 mb-1.5">
                      نام و نام خانوادگی
                    </label>
                    <input
                      type="text"
                      placeholder="مثلاً: سهراب سپهری"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-[#E7E3D8] bg-[#FAF7F0]/60 text-sm focus:outline-none focus:border-olive-600 focus:bg-white transition-colors"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-navy-800 mb-1.5">
                      شماره تماس
                    </label>
                    <input
                      type="text"
                      placeholder="مثلاً: ۰۹۱۳۰۰۰۰۰۰۰"
                      value={formData.contact}
                      onChange={(e) => setFormData({ ...formData, contact: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-[#E7E3D8] bg-[#FAF7F0]/60 text-sm focus:outline-none focus:border-olive-600 focus:bg-white transition-colors dir-ltr text-right"
                      required
                    />
                  </div>
                </div>

                {submitError && (
                  <p className="mt-4 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-center">
                    {submitError}
                  </p>
                )}
                <div className="flex-1 flex items-center">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3 px-6 rounded-xl bg-navy-800 hover:bg-navy-900 disabled:bg-stone-400 text-white text-sm font-medium transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 size={16} className="animate-spin text-olive-300" />
                        <span>در حال ثبت همراهی...</span>
                      </>
                    ) : (
                      <>
                        <Send size={15} />
                        <span>اعلام همراهی و ثبت حضور</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* <div className="mt-6 pt-4 border-t border-[#E7E3D8]/60 text-xs text-[#8C9681]">
              <span>همراه داشتن کتاب یا شعر دلخواه آزاد است</span>
            </div> */}
          </div>

        </div>

      </div>
    </section>
  );
}
