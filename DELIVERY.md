# التسليم — خطوات بالترتيب

قايمة تتّبع مرة واحدة. كل خطوة ليها مكانها بالظبط.

## ١. الريبو والموقع (٥ دقايق)
1. اعمل ريبو جديد باسم مقترح `meridian-store`، وفك ضغط الحزمة في **جذر الريبو** (مش جوه فولدر).
2. ارفع الملفات كلها على فرع `main`.
3. Settings ← Pages ← Source: **Deploy from a branch** ← Branch: `main` / `/ (root)` ← Save.
4. افتح الرابط اللي هيظهر. المفروض تلاقي المتجر شغال بثلاث تطبيقات، وLoadly فيها زرار تحميل. **مفيش build step، ومفيش Action محتاج يشتغل عشان الصفحة تظهر.**

## ٢. فايربيز
1. Firebase Console: إما مشروع جديد للمتجر، أو `loadly-4110c` بعد موافقة منفصلة (شوف التنبيه تحت).
2. Authentication ← Sign-in method ← Google: شغّله. وبعدين Authentication ← Settings ← Authorized domains: ضيف دومين Pages بتاعك.
3. Firestore Database ← Create database ← Production mode.
4. Project settings ← Your apps ← Web app: خد قيم الـconfig، وحطها في `brand.js` في الست خانات، وبدّل `liveData` لـ `true`، وارفع الملف تاني.

## ٣. القواعد وأول مالك
1. Firestore ← Rules: الصق محتوى `firestore.rules` واقراها الأول (مكتوب فوقها إنها **مش متجرّبة**)، وبعدين Publish.
2. Firestore ← Data ← ابدأ مجموعة `admins` ← مستند باسم إيميل المالك ← حقل `role` = `owner`.
3. افتح `/admin/` على نفس الدومين. سجّل دخول بالإيميل ده. لو ظهر «مش في قائمة الفريق» يبقى المستند مش متطابق بالحرف.

## ٤. السر، وأول Release، وأول تشغيل للـAction
**الترتيب مهم، ومكتوب بالترتيب ده عشان لو اتغيّر يبقى المتجر فاضي.**

1. Firebase Console ← Project settings ← Service accounts ← Generate new private key (JSON).
2. في الريبو: Settings ← Secrets and variables ← Actions ← New repository secret، الاسم `FIREBASE_SERVICE_ACCOUNT`، والقيمة محتوى ملف الـJSON كامل.
3. في Firestore، املأ مستند كل تطبيق: `apps/loadly` بحقل `repo` = `owner/repo` بتاع ريبو التطبيقات، وحقل `tagPrefix` = `loadly`. وكرّرها لـ`apps/lumen` (`lumen`) و`apps/lamma` (`lamma`). **`tagPrefix` هو اللي بيربط الإصدار بالتطبيق؛ من غيره مفيش إصدارات بتظهر.**
4. GitHub ← ريبو التطبيقات ← Releases ← Draft a new release ← Tag **`loadly-v1.1.9`** ← ارفع الـAPK كـasset ← Publish.
5. Actions ← catalog snapshot ← **Run workflow** (تشغيل بإيد). الـAction مابيشتغلش لوحده على push، فده التشغيل الأول.
6. اتأكد إن اللقطة اتغيّرت: افتح `data/catalog.json` في الريبو، لازم تلاقي `generatedAt` جديد، و`releases` فيها `loadly-v1.1.9`، و`downloadUrl` بقى رابط الـRelease. وبعدها افتح صفحة Loadly على الموقع.

**لو شغّلت الـAction قبل ما تعمل الـRelease**، صفحة Loadly هتفضل من غير زرار تحميل لحد ما تعمله — اللقطة بتصدّق الـReleases، مش الصف المكتوب بإيد.

## ٥. بعد كده: كل إصدار جديد
1. GitHub ← Releases ← Draft a new release ← Tag بالشكل ده بالظبط: **`loadly-v<version>`** أو **`lumen-v<version>`** أو **`lamma-v<version>`** (أمثلة: `loadly-v1.2.0`، `lumen-v1.5`، `lamma-v1.2`) ← ارفع الـAPK كـasset ← Publish. **ضيف، متمسحش الـAPK القديم.**
2. `/admin/` ← اختار التطبيق ← «ملاحظات الإصدار» ← اختار الـtag من القايمة ← اكتب العربي ← حفظ. اللوحة بتضيف العربي بس؛ مفيش زرار فيها بيعمل إصدار أو بيرفع ملف.
3. الإصدار بيظهر على الموقع بعد أقرب دورة للـAction (كل ربع ساعة). لو الـAction فشل أو اتأخر، الظهور يتأخر معاه.

**البادئة هي كل حاجة.** `loadly-…` بيروح لصفحة Loadly، و`lumen-…` لصفحة Lumen، حتى لو التلاتة في ريبو واحد. أي tag مش بالشكل ده بيتجاهل، والـAction بيطبع تحذير في اللوج.

## تنبيهات
- **`data/catalog.json` في الحزمة لقطة أولية مكتوبة بإيد** عشان الصفحة تظهر من أول يوم، وفيها صف Loadly بيشاور على ملف الـAPK الحالي على موقع Loadly. أول تشغيل للـAction بيستبدلها. متعدّلهاش بإيد بعد كده.
- **قواعد `firestore.rules` مش متجرّبة.** لو المتجر هيتحط جوه `loadly-4110c`، متستبدلش القواعد الحالية قبل ما تتأكد إن قراءات تطبيق Loadly شغالة زي ما هي.
- **اللوحة مش بتنشر ملفات.** الإصدار بيتعمل على GitHub، واللوحة بتوصفه ويكتب العربي بتاعه.
- **اللقطة ممكن تتأخر أو تقف.** جيتهب بيقول إن التشغيل المجدول بيتأخر وقت الزحمة وممكن بعض التشغيلات تتلغي، وإن الـworkflow المجدول في ريبو عام بيتوقف لوحده بعد ٦٠ يوم من غير أي نشاط في الريبو. لو حصل، الصفحات بتفضل زي ما هي على آخر لقطة من غير أي رسالة خطأ: شغّل الـworkflow بإيد من تبويب Actions، أو أعد تفعيله من نفس التبويب.
- **الإصدارات مابتتجابش من المتصفح.** GitHub بيدي ٦٠ طلب في الساعة من غير توكن، فالقراءة بتحصل في الـAction وبس، والموقع بيقرا اللقطة.
- `admin/preview.html` عرض تجريبي ببيانات في الذاكرة، مش مربوط بأي حاجة. مش محتاج ترفعه، ومش هيضر لو اترفع.
