# مرسى — Marsa

متجر تطبيقات ميريديان، صفحة ثابتة على GitHub Pages:

**https://yassermohammedfi-del.github.io/meridian-store/**

## إيه اللي شغال دلوقتي

- `index.html` — كل التطبيقات. `app.html?app=<slug>` — صفحة التطبيق.
- `data/catalog.json` — اللقطة اللي المتجر بيرندر منها. مكتوبة بإيد ومحدَّثة بإيد.
- ملفات الـAPK في **جذر الريبو**، وروابط التحميل في اللقطة بتشاور عليها مباشرة.
- الأيقونات في جذر الريبو كمان: `loadly-mark-onpage-512.png` (صفحة التطبيق)،
  `loadly-card-512.png` (الكارت)، `lumen-512.png` و`lamma-512.png` (مستخرجة من
  أيقونة كل تطبيق جوه الـAPK نفسه).
- **مفيش فايربيز، ومفيش GitHub Actions، ومفيش لوحة إدارة مربوطة.** المرحلة الأولى
  ملفات ثابتة بس. `firestore.rules` و`admin/` و`tools/` موجودين كملفات لسه مش
  موصولة بأي حاجة.

## التطبيقات

| التطبيق | الإصدار | الباكدج | الملف |
|---|---|---|---|
| Loadly | 2.0.5 (vc32) | `com.snag.app` | `Loadly-2.0.5-vc32-85c5d919.apk` |
| Lumen | 1.5 (vc6) | `com.lumen.gallery` | `LUMEN-1.5-021ff976.apk` |
| لمة | 1.0 (vc1) | `com.lamma.party` | `lamma-1.2-5f25a0cc.apk` |

اسم الملف `lamma-1.2-…` جاي من التسليم، لكن الـAPK نفسه بيعلن 1.0 وبناء 1،
والمتجر بيعرض اللي الملف بيعلنه. لما يجي بناء متزّود الرقم، ارفعه وحدّث اللقطة.

## إضافة إصدار جديد

1. ارفع الـAPK الجديد في جذر الريبو. **متمسحش أي ملف قديم.**
2. عدّل `data/catalog.json`: `currentVersionName` و`currentVersionCode` و`sizeBytes`
   و`downloadUrl`، وزوّد صف في `releases` بنفس اسم الملف.
3. ارفع التعديل. الصفحة بتتحدّث بعد دقيقة تقريبًا (بناء GitHub Pages).

مفيش build step. الموقع ملفات ثابتة زي ما هي.

## اللي لسه مرحلة تانية

`DELIVERY.md` فيه خطة فايربيز واللوحة والـAction المجدول. مفيش حاجة منها اتعملت
في الريبو ده، ومفيش `FIREBASE_SERVICE_ACCOUNT` ولا workflow. `HANDOVER.md` و
`catalog-schema.md` و`firestore.rules` و`tools/` مرجع للمرحلة دي.

الموقع الشغّال بتاع Loadly على `yassermohammedfi-del/loadly` مالوش علاقة بالريبو ده
ومحدش لمسه.
