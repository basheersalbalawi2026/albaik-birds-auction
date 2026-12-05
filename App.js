import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, Image, KeyboardAvoidingView,
  Modal, Platform, SafeAreaView, ScrollView, StyleSheet, Text,
  TextInput, TouchableOpacity, View
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from './src/supabase';

const C = {
  bg: '#101419', panel: '#1b222a', panel2: '#242d37',
  gold: '#d7a84b', text: '#f5f5f5', muted: '#aab3bd',
  green: '#269b67', red: '#bd4b4b', line: '#303b46'
};

function Btn({ title, onPress, color = C.gold, disabled = false }) {
  return <TouchableOpacity disabled={disabled} onPress={onPress}
    style={[styles.btn, { backgroundColor: color, opacity: disabled ? 0.5 : 1 }]}>
    <Text style={styles.btnText}>{title}</Text>
  </TouchableOpacity>;
}
function Field(props) {
  return <TextInput placeholderTextColor="#89939e" style={styles.input}
    textAlign="right" {...props} />;
}
function Notice({ children }) {
  return <Text style={styles.notice}>{children}</Text>;
}

export default function App() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('feed');
  const [listings, setListings] = useState([]);
  const [profiles, setProfiles] = useState({});
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [authMode, setAuthMode] = useState('login');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [media, setMedia] = useState([]);
  const [saving, setSaving] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [selected, setSelected] = useState(null);
  const [comment, setComment] = useState('');
  const [comments, setComments] = useState([]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session?.user) bootstrap();
    else { setListings([]); setIsAdmin(false); }
  }, [session?.user?.id]);

  async function bootstrap() {
    await ensureProfile();
    await checkAdmin();
    await loadListings();
  }

  async function ensureProfile() {
    const u = session.user;
    const { data } = await supabase.from('profiles').select('*').eq('id', u.id).maybeSingle();
    if (data) {
      setUsername(data.username || '');
      setPhone(data.phone || '');
    } else {
      await supabase.from('profiles').upsert({
        id: u.id, username: u.user_metadata?.username || u.email?.split('@')[0] || 'مستخدم'
      });
    }
  }

  async function checkAdmin() {
    const { data, error } = await supabase.rpc('is_admin');
    if (error) { setIsAdmin(false); return; }
    setIsAdmin(!!data);
  }

  async function loadListings() {
    const { data, error } = await supabase.from('auctions')
      .select('id,user_id,title,description,status,created_at,auction_media(id,media_url,media_type)')
      .eq('status', 'approved').order('created_at', { ascending: false });
    if (error) { Alert.alert('تعذر تحميل الإعلانات', error.message); return; }
    setListings(data || []);
  }

  async function authenticate() {
    if (!email.trim() || !password) return Alert.alert('تنبيه', 'أدخل البريد الإلكتروني وكلمة المرور.');
    setSaving(true);
    let result;
    if (authMode === 'signup') {
      result = await supabase.auth.signUp({
        email: email.trim(), password,
        options: { data: { username: username.trim() || email.split('@')[0] } }
      });
    } else {
      result = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    }
    setSaving(false);
    if (result.error) Alert.alert('تعذر تسجيل الدخول', result.error.message);
    else if (authMode === 'signup' && !result.data.session) {
      Alert.alert('تحقق من بريدك', 'أرسلنا رسالة تأكيد إلى بريدك الإلكتروني.');
    }
  }

  async function saveProfile() {
    const { error } = await supabase.from('profiles').upsert({
      id: session.user.id, username: username.trim(), phone: phone.trim()
    });
    if (error) Alert.alert('تعذر حفظ الملف الشخصي', error.message);
    else Alert.alert('تم', 'تم حفظ بيانات حسابك.');
  }

  async function pickMedia() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return Alert.alert('إذن مطلوب', 'اسمح للتطبيق بالوصول إلى الصور والفيديوهات.');
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'], allowsMultipleSelection: true,
      quality: 0.85, videoMaxDuration: 90
    });
    if (!result.canceled) setMedia(result.assets || []);
  }

  async function createListing() {
    if (!title.trim() || !description.trim()) return Alert.alert('بيانات ناقصة', 'اكتب عنوان الإعلان والوصف.');
    if (!session?.user) return;
    setSaving(true);
    try {
      const { data: auction, error: insertError } = await supabase.from('auctions').insert({
        user_id: session.user.id, title: title.trim(),
        description: description.trim(), status: 'pending', is_published: false
      }).select().single();
      if (insertError) throw insertError;

      for (const asset of media) {
        const response = await fetch(asset.uri);
        const blob = await response.blob();
        const ext = (asset.fileName?.split('.').pop() || (asset.type === 'video' ? 'mp4' : 'jpg')).toLowerCase();
        const path = `${session.user.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const contentType = asset.mimeType || (asset.type === 'video' ? 'video/mp4' : 'image/jpeg');
        const { error: uploadError } = await supabase.storage.from('auction-media').upload(path, blob, { contentType, upsert: false });
        if (uploadError) throw uploadError;
        const { data: publicData } = supabase.storage.from('auction-media').getPublicUrl(path);
        const { error: mediaError } = await supabase.from('auction_media').insert({
          auction_id: auction.id, user_id: session.user.id,
          media_url: publicData.publicUrl, media_type: asset.type === 'video' ? 'video' : 'image'
        });
        if (mediaError) throw mediaError;
      }
      setTitle(''); setDescription(''); setPrice(''); setMedia([]);
      Alert.alert('تم إرسال الإعلان', 'إعلانك الآن قيد المراجعة ولن يظهر للناس قبل موافقة المدير.');
      setTab('feed');
    } catch (e) {
      Alert.alert('تعذر نشر الإعلان', e.message || 'حدث خطأ غير متوقع');
    } finally { setSaving(false); }
  }

  async function loadAdminListings() {
    const { data, error } = await supabase.from('auctions')
      .select('id,user_id,title,description,status,created_at,auction_media(id,media_url,media_type)')
      .eq('status', 'pending').order('created_at', { ascending: true });
    if (error) Alert.alert('تعذر تحميل الطلبات', error.message);
    else setListings(data || []);
  }

  async function moderate(item, status) {
    const { error } = await supabase.from('auctions')
      .update({ status, is_published: status === 'approved' })
      .eq('id', item.id);
    if (error) return Alert.alert('تعذر تحديث الإعلان', error.message);
    Alert.alert('تم', status === 'approved' ? 'تمت الموافقة على الإعلان.' : 'تم رفض الإعلان.');
    setSelected(null);
    await loadAdminListings();
  }

  async function openComments(item) {
    setSelected(item);
    const { data, error } = await supabase.from('comments')
      .select('id,user_id,content,created_at').eq('auction_id', item.id)
      .order('created_at', { ascending: true });
    if (!error) setComments(data || []);
  }

  async function addComment() {
    if (!comment.trim() || !selected) return;
    const { error } = await supabase.from('comments').insert({
      auction_id: selected.id, user_id: session.user.id, content: comment.trim()
    });
    if (error) Alert.alert('تعذر إضافة التعليق', error.message);
    else {
      setComment('');
      const { data } = await supabase.from('comments').select('*')
        .eq('auction_id', selected.id).order('created_at');
      setComments(data || []);
    }
  }

  async function getPhone(userId) {
    const { data } = await supabase.from('profiles').select('phone,username').eq('id', userId).maybeSingle();
    if (data) Alert.alert(data.username || 'صاحب الإعلان', data.phone || 'لم يضف رقم هاتفه بعد.');
  }

  if (loading) return <SafeAreaView style={styles.center}><ActivityIndicator color={C.gold} /></SafeAreaView>;

  if (!session) return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.auth}>
        <Text style={styles.logo}>🐓</Text>
        <Text style={styles.brand}>مزاد البيك للطيور</Text>
        <Text style={styles.sub}>سوق الطيور ومربيها</Text>
        {authMode === 'signup' && <Field placeholder="اسم المستخدم" value={username} onChangeText={setUsername} />}
        <Field placeholder="البريد الإلكتروني" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
        <Field placeholder="كلمة المرور" secureTextEntry value={password} onChangeText={setPassword} />
        <Btn title={saving ? 'يرجى الانتظار...' : authMode === 'login' ? 'تسجيل الدخول' : 'إنشاء حساب'} onPress={authenticate} disabled={saving} />
        <TouchableOpacity onPress={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')}>
          <Text style={styles.link}>{authMode === 'login' ? 'ليس لديك حساب؟ أنشئ حساباً' : 'لديك حساب؟ سجل الدخول'}</Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );

  const feed = tab === 'feed';
  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Text style={styles.brandSmall}>🐓 مزاد البيك للطيور</Text>
        <TouchableOpacity onPress={() => supabase.auth.signOut()}><Text style={styles.link}>خروج</Text></TouchableOpacity>
      </View>

      {tab === 'feed' && <FlatList
        data={listings} keyExtractor={x => x.id}
        contentContainerStyle={styles.list}
        refreshing={false} onRefresh={loadListings}
        ListEmptyComponent={<Notice>لا توجد إعلانات منشورة حالياً. كن أول من يضيف إعلاناً!</Notice>}
        renderItem={({ item }) => {
          const first = item.auction_media?.[0];
          return <View style={styles.card}>
            {first?.media_type === 'image' && <Image source={{ uri: first.media_url }} style={styles.media} />}
            {first?.media_type === 'video' && <View style={[styles.media, styles.videoBox]}><Text style={styles.white}>🎬 فيديو مرفق</Text></View>}
            <Text style={styles.cardTitle}>{item.title}</Text>
            <Text style={styles.cardBody}>{item.description}</Text>
            <View style={styles.actions}>
              <TouchableOpacity onPress={() => openComments(item)}><Text style={styles.link}>التعليقات</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => getPhone(item.user_id)}><Text style={styles.link}>اتصل بالبائع</Text></TouchableOpacity>
            </View>
          </View>;
        }}
      />}

      {tab === 'add' && <ScrollView contentContainerStyle={styles.form}>
        <Text style={styles.section}>إضافة إعلان جديد</Text>
        <Field placeholder="عنوان الإعلان (مثلاً: ديك براهما)" value={title} onChangeText={setTitle} />
        <Field placeholder="وصف الطيور والعمر والسلالة والمحافظة" value={description} onChangeText={setDescription} multiline />
        <Btn title={`اختيار صور وفيديوهات (${media.length})`} onPress={pickMedia} color={C.panel2} />
        {media.map((m, i) => <Text key={i} style={styles.muted}>{m.type === 'video' ? '🎬 فيديو' : '🖼 صورة'} {i + 1}</Text>)}
        <Notice>سيُرسل الإعلان للمراجعة، ولن يظهر للعامة إلا بعد موافقة المدير.</Notice>
        <Btn title={saving ? 'جارٍ الإرسال...' : 'إرسال للمراجعة'} onPress={createListing} disabled={saving} />
      </ScrollView>}

      {tab === 'admin' && <View style={{ flex: 1 }}>
        <View style={styles.rowBetween}>
          <Text style={styles.section}>طلبات الموافقة</Text>
          <TouchableOpacity onPress={loadAdminListings}><Text style={styles.link}>تحديث</Text></TouchableOpacity>
        </View>
        {!isAdmin ? <Notice>هذه الصفحة مخصصة للمدير فقط.</Notice> :
          <FlatList data={listings} keyExtractor={x => x.id} contentContainerStyle={styles.list}
            ListEmptyComponent={<Notice>لا توجد إعلانات بانتظار المراجعة.</Notice>}
            renderItem={({ item }) => <View style={styles.card}>
              <Text style={styles.cardTitle}>{item.title}</Text>
              <Text style={styles.cardBody}>{item.description}</Text>
              <View style={styles.actions}>
                <Btn title="موافقة" color={C.green} onPress={() => moderate(item, 'approved')} />
                <Btn title="رفض" color={C.red} onPress={() => moderate(item, 'rejected')} />
              </View>
            </View>} />}
      </View>}

      {tab === 'profile' && <ScrollView contentContainerStyle={styles.form}>
        <Text style={styles.section}>حسابي</Text>
        <Field placeholder="اسم المستخدم" value={username} onChangeText={setUsername} />
        <Field placeholder="رقم الهاتف للتواصل" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
        <Btn title="حفظ البيانات" onPress={saveProfile} />
        <Notice>يمكن للمشترين رؤية رقم الهاتف عند فتح إعلانك المنشور.</Notice>
      </ScrollView>}

      <View style={styles.nav}>
        <Nav label="الرئيسية" active={tab === 'feed'} onPress={() => { setTab('feed'); loadListings(); }} />
        <Nav label="أضف إعلاناً" active={tab === 'add'} onPress={() => setTab('add')} />
        {isAdmin && <Nav label="الإدارة" active={tab === 'admin'} onPress={() => { setTab('admin'); loadAdminListings(); }} />}
        <Nav label="حسابي" active={tab === 'profile'} onPress={() => setTab('profile')} />
      </View>

      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <View style={styles.modalShade}><View style={styles.modal}>
          <View style={styles.rowBetween}>
            <Text style={styles.section}>التعليقات</Text>
            <TouchableOpacity onPress={() => setSelected(null)}><Text style={styles.link}>إغلاق</Text></TouchableOpacity>
          </View>
          <FlatList data={comments} keyExtractor={x => x.id}
            ListEmptyComponent={<Notice>لا توجد تعليقات بعد.</Notice>}
            renderItem={({ item }) => <Text style={styles.comment}>{item.content}</Text>} />
          <Field placeholder="اكتب تعليقك..." value={comment} onChangeText={setComment} />
          <Btn title="إرسال التعليق" onPress={addComment} />
        </View></View>
      </Modal>
    </SafeAreaView>
  );
}

function Nav({ label, active, onPress }) {
  return <TouchableOpacity onPress={onPress} style={styles.navItem}>
    <Text style={[styles.navText, active && { color: C.gold }]}>{label}</Text>
  </TouchableOpacity>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  center: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  auth: { flex: 1, justifyContent: 'center', padding: 24, gap: 14 },
  logo: { fontSize: 54, textAlign: 'center' },
  brand: { color: C.gold, fontSize: 28, fontWeight: '900', textAlign: 'center' },
  brandSmall: { color: C.gold, fontSize: 19, fontWeight: '900' },
  sub: { color: C.muted, textAlign: 'center', marginBottom: 20 },
  header: { padding: 16, flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderColor: C.line },
  input: { backgroundColor: C.panel, borderColor: C.line, borderWidth: 1, borderRadius: 12, padding: 14, color: C.text, fontSize: 15, marginVertical: 6, minHeight: 50 },
  btn: { paddingVertical: 13, paddingHorizontal: 18, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginVertical: 5 },
  btnText: { color: '#101419', fontWeight: '900', fontSize: 15 },
  link: { color: C.gold, fontWeight: '700', padding: 8, textAlign: 'center' },
  list: { padding: 14, paddingBottom: 25 },
  card: { backgroundColor: C.panel, borderRadius: 16, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: C.line },
  media: { width: '100%', height: 210, borderRadius: 12, backgroundColor: C.panel2, marginBottom: 10 },
  videoBox: { alignItems: 'center', justifyContent: 'center' },
  white: { color: C.text, fontSize: 18 },
  cardTitle: { color: C.text, fontSize: 19, fontWeight: '900', textAlign: 'right', marginBottom: 6 },
  cardBody: { color: C.muted, fontSize: 15, textAlign: 'right', lineHeight: 23 },
  actions: { flexDirection: 'row-reverse', justifyContent: 'space-around', alignItems: 'center', marginTop: 10, gap: 8 },
  form: { padding: 16, paddingBottom: 30 },
  section: { color: C.text, fontSize: 20, fontWeight: '900', textAlign: 'right', marginVertical: 12 },
  notice: { color: C.muted, textAlign: 'right', lineHeight: 23, padding: 12 },
  muted: { color: C.muted, textAlign: 'right', padding: 4 },
  nav: { flexDirection: 'row-reverse', justifyContent: 'space-around', paddingVertical: 10, backgroundColor: C.panel, borderTopWidth: 1, borderColor: C.line },
  navItem: { padding: 5 },
  navText: { color: C.muted, fontWeight: '700', fontSize: 12 },
  modalShade: { flex: 1, backgroundColor: '#000b', justifyContent: 'flex-end' },
  modal: { backgroundColor: C.bg, padding: 18, height: '75%', borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  comment: { color: C.text, textAlign: 'right', backgroundColor: C.panel, padding: 12, borderRadius: 10, marginVertical: 4 },
  rowBetween: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14 }
});
