# مزاد البيك للطيور — نسخة البداية

هذه نسخة أولية قابلة للتشغيل محلياً باستخدام Expo / React Native وSupabase.

## الموجود في النسخة
- إنشاء حساب وتسجيل الدخول بالبريد وكلمة المرور.
- عرض الإعلانات الموافق عليها فقط.
- إرسال إعلان جديد مع صور وفيديوهات إلى bucket `auction-media`.
- وضع الإعلان بحالة `pending` لحين موافقة المدير.
- صفحة إدارة للمستخدم الذي ترجع له دالة `is_admin()`.
- التعليقات على الإعلانات.
- صفحة الملف الشخصي لحفظ الاسم ورقم الهاتف.

## مهم قبل التشغيل
1. تأكد أن Supabase URL وPublishable Key في `src/supabase.js` صحيحان.
2. اسم bucket يجب أن يكون `auction-media`.
3. الجداول المتوقعة:
   - `profiles(id, username, avatar_url, created_at)` مع إضافة `phone`.
   - `auctions(id, user_id, title, description, is_published, status, created_at)`.
   - `auction_media(id, auction_id, user_id, media_url, media_type, created_at)`.
   - `comments(id, auction_id, user_id, content, created_at)`.
   - `admin_users(user_id, created_at)`.
4. يجب أن تكون دالة `public.is_admin()` موجودة وصحيحة.
5. لا تضع أبداً مفتاح `service_role` داخل التطبيق.

## تشغيل المشروع
تحتاج إلى كمبيوتر عليه Node.js وnpm:
```bash
npm install
npx expo start
```
ثم افتح Expo Go على هاتف Android وامسح QR.

## إنشاء APK / AAB
لإنشاء نسخة Android قابلة للنشر ستحتاج إعداد EAS Build من Expo بحساب مطور، ثم:
```bash
npx eas-cli build:configure
npx eas-cli build --platform android
```
للنشر على Google Play استخدم ملف AAB الناتج وأكمل متطلبات Play Console.

## حدود النسخة الحالية
- التواصل برقم الهاتف موجود كعرض بيانات الملف الشخصي.
- جدول الرسائل الخاصة موجود في ملف SQL اختياري، لكن واجهة المحادثة لم تُنفذ بعد.
- عرض الفيديو داخل بطاقة الإعلان يحتاج إضافة مشغل فيديو في مرحلة لاحقة؛ حالياً يظهر مؤشر وجود فيديو.
- واجهة الموافقة تعرض الإعلانات المعلقة، لكن يجب اختبار سياسات RLS على مشروعك قبل الاستخدام الفعلي.
- يجب ضبط تخزين الملفات وسياسات القراءة بحيث لا تكون روابط الإعلانات المعلقة متاحة للعامة. لا تغيّر bucket إلى Private قبل إعداد signed URLs وسياسات القراءة المناسبة في التطبيق.
- السعر غير محفوظ حالياً لأن جدول auctions الأصلي لم يتضمن عمود price. أضف العمود لاحقاً بعد اعتماد تصميم السعر.
