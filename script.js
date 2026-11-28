let users = []; let piket = []; let tabungan = []; let chats = []; let driveLink = "https://drive.google.com";
let currentUser = JSON.parse(sessionStorage.getItem('app_current_user')) || null;
let firebaseReady = false; let selectedSiswaTabungan = null; let selectedChatUser = null;
let pressTimer;
let deferredPrompt;

const defaultUsers = [
  {nama:"Administrator Utama",username:"admin",password:"123",role:"admin",status:"offline"},
  {nama:"Developer Sistem",username:"dev",password:"123",role:"developer",status:"offline"}
];
const defaultPiket = [{hari:"Senin",anggota:"Fauzan, Raisya"},{hari:"Selasa",anggota:"Budi, Siti"},{hari:"Rabu",anggota:"Joko"},{hari:"Kamis",anggota:"Doni, Maya"},{hari:"Jumat",anggota:"Eko, Dian"}];

// ================= NOTIFIKASI =================
function showAlert(pesan, judul = "⚠️ Peringatan") {
  document.getElementById('alert-title').innerText = judul;
  document.getElementById('alert-message').innerText = pesan;
  document.getElementById('custom-alert').classList.add('show');
}
function tutupAlert() { document.getElementById('custom-alert').classList.remove('show'); }

// ================= PWA =================
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); deferredPrompt = e;
  if(!window.matchMedia('(display-mode: standalone)').matches && !window.navigator.standalone){
    document.getElementById('btn-install-pwa').style.display = 'block';
  }
});
function installPWA() {
  if(deferredPrompt) {
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then((r) => { if(r.outcome==='accepted') document.getElementById('btn-install-pwa').style.display='none'; deferredPrompt=null; });
  } else { showAlert("Untuk menginstall: Klik menu titik tiga di Chrome, lalu pilih 'Tambahkan ke Layar Utama'."); }
}

// ================= ANIMASI =================
function jalankanGacha() {
  document.querySelectorAll('.gacha-num').forEach(el => {
    const target = parseInt(el.getAttribute('data-target'));
    if(isNaN(target)) return;
    let current = 0;
    const step = Math.ceil(target / 60);
    const interval = setInterval(() => {
      current += step;
      if(current >= target) { current = target; clearInterval(interval); }
      el.innerText = current;
    }, 50);
  });
}
function initProgressBar() {
  const barTkj = document.getElementById('bar-tkj');
  if(!barTkj) return;
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) { barTkj.style.transition='width 2.5s ease-out'; barTkj.style.width='82%'; observer.unobserve(entry.target); }
    });
  }, { threshold: 0.2 });
  const s = barTkj.closest('.section'); if(s) observer.observe(s);
}
function initScrollReveal() {
  const o = new IntersectionObserver((entries) => {
    entries.forEach((entry, i) => {
      if (entry.isIntersecting) { setTimeout(()=>entry.target.classList.add('active'), i*150); o.unobserve(entry.target); }
    });
  }, { threshold: 0.15 });
  document.querySelectorAll('.reveal').forEach(el => o.observe(el));
}

function updateClock() {
  const now = new Date();
  const el = document.getElementById('clock-time');
  if(el) el.innerText = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}:${String(now.getSeconds()).padStart(2,'0')}`;
  const elDate = document.getElementById('clock-date');
  if(elDate) elDate.innerText = now.toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const elSalam = document.getElementById('salam-text');
  if(elSalam && currentUser) {
    const h = now.getHours(); let salam = "Selamat Malam";
    if(h>=4&&h<11) salam="Selamat Pagi"; else if(h>=11&&h<15) salam="Selamat Siang"; else if(h>=15&&h<18) salam="Selamat Sore";
    elSalam.innerText = `${salam}, ${currentUser.nama}! 👋`;
  }
}
setInterval(updateClock, 1000);

window.addEventListener('firebase-ready', () => {
  firebaseReady = true; updateClock();
  initFirebaseListeners(); initScrollReveal(); jalankanGacha(); initProgressBar();
});

// ================= FIREBASE LISTENERS =================
function initFirebaseListeners(){
  window.fbOnValue(window.fbRef(window.db, 'users'), (snap) => {
    const data = snap.val();
    if(data){ users = Object.keys(data).map(k => ({...data[k], _key: k})); }
    else { defaultUsers.forEach(u => window.fbSet(window.fbPush(window.fbRef(window.db,'users')), u)); }
    if(currentUser){ const f=users.find(u=>u.username===currentUser.username); if(f){currentUser=f; sessionStorage.setItem('app_current_user',JSON.stringify(f));} }
    if(currentUser && currentUser.role==='developer') renderTabelAkun();
  });

  window.fbOnValue(window.fbRef(window.db, 'piket'), (snap) => {
    const data = snap.val();
    if(data){ piket = Object.keys(data).map(k => ({...data[k], _key:k})); }
    else { defaultPiket.forEach(p => window.fbSet(window.fbRef(window.db,'piket/'+p.hari), p)); }
    renderPiket(); renderLandingPiket();
    if(currentUser && !document.getElementById('page-dashboard').classList.contains('hidden')) renderDashboard();
  });

  window.fbOnValue(window.fbRef(window.db, 'tabungan'), (snap) => {
    const data = snap.val();
    tabungan = data ? Object.keys(data).map(k=>({...data[k],_key:k})) : [];
    if(currentUser && !document.getElementById('page-tabungan').classList.contains('hidden')) renderTabungan();
  });

  window.fbOnValue(window.fbRef(window.db, 'chats'), (snap) => {
    const data = snap.val();
    chats = data ? Object.keys(data).map(k=>({...data[k],_key:k})) : [];
    if(currentUser) updateNotifBadges();
    if(currentUser && currentUser.role==='developer') {
      if(!document.getElementById('page-inbox').classList.contains('hidden')) renderInbox();
      if(selectedChatUser && !document.getElementById('chat-dev-view').classList.contains('hidden')) renderChatDev();
    } else if(currentUser) {
      if(!document.getElementById('page-chat').classList.contains('hidden')) renderChatUser();
    }
  });

  window.fbOnValue(window.fbRef(window.db, 'settings/driveLink'), (snap) => {
    driveLink = snap.val() || "https://drive.google.com";
    if(currentUser && !document.getElementById('page-foto').classList.contains('hidden')) renderFotoPage();
  });

  document.getElementById('loading-overlay').classList.add('hidden');

  if(currentUser){
    document.getElementById('public-menu').classList.add('hidden');
    document.getElementById('private-menu').classList.remove('hidden');
    document.getElementById('app-section').classList.remove('hidden');
    inisialisasiSesiUI(); showPage('page-dashboard'); setupPresence(currentUser._key);
  } else {
    document.getElementById('public-menu').classList.remove('hidden');
    document.getElementById('private-menu').classList.add('hidden');
    showPage('page-landing');
  }
}

function setupPresence(userKey) {
  if(!userKey) return;
  const sRef = window.fbRef(window.db, 'users/' + userKey + '/status');
  window.fbOnValue(window.fbRef(window.db, '.info/connected'), (snap) => {
    if (snap.val() === true) { window.fbOnDisconnect(sRef).set('offline'); window.fbSet(sRef, 'online'); }
  });
}

function updateNotifBadges() {
  const g = document.getElementById('global-notif');
  if(!currentUser || !g) return;
  let unread = currentUser.role==='developer'
    ? chats.filter(c=>c.sender!=='dev'&&!c.readByDev).length
    : chats.filter(c=>c.username===currentUser.username&&c.sender==='dev'&&!c.readByUser).length;
  g.innerText = unread; g.classList.toggle('hidden', unread===0);
}
function markReadDev() { chats.filter(c=>c.sender!=='dev'&&!c.readByDev).forEach(c=>window.fbUpdate(window.fbRef(window.db,'chats/'+c._key),{readByDev:true})); }
function markReadUser(u) { chats.filter(c=>c.username===u&&c.sender==='dev'&&!c.readByUser).forEach(c=>window.fbUpdate(window.fbRef(window.db,'chats/'+c._key),{readByUser:true})); }

// ================= DEVICE DETECTION =================
function getNamaDevice() {
  const ua = navigator.userAgent;
  let os = "Unknown OS";
  if (ua.indexOf("Android") > -1) os = "Android";
  else if (ua.indexOf("iPhone") > -1) os = "iPhone";
  else if (ua.indexOf("iPad") > -1) os = "iPad";
  else if (ua.indexOf("Windows") > -1) os = "Windows";
  else if (ua.indexOf("Mac") > -1) os = "Mac";
  else if (ua.indexOf("Linux") > -1) os = "Linux";

  let browser = "Unknown Browser";
  if (ua.indexOf("Chrome") > -1) browser = "Chrome";
  else if (ua.indexOf("Firefox") > -1) browser = "Firefox";
  else if (ua.indexOf("Safari") > -1) browser = "Safari";

  return `${os} - ${browser}`;
}

function catatDeviceAktif(userKey) {
  if (!userKey) return;
  const deviceName = getNamaDevice();
  const deviceId = btoa(deviceName + window.screen.width + "x" + window.screen.height);
  const waktuLogin = new Date().toISOString();
  
  window.fbUpdate(window.fbRef(window.db, 'users/' + userKey + '/devices/' + deviceId), {
    namaDevice: deviceName,
    waktuTerakhirAktif: waktuLogin
  });
}

// ================= LOGIN/LOGOUT =================
function handleLogin(){
  if(!firebaseReady){ showAlert("Database belum terhubung."); return; }
  const u=document.getElementById('login-username').value.trim();
  const p=document.getElementById('login-password').value.trim();
  const r=document.getElementById('login-role-select').value;
  const remember=document.getElementById('remember-me').checked;
  const found=users.find(x=>x.username===u&&x.password===p&&x.role===r);
  if(!found){ showAlert("Username, Password, atau Akses Masuk salah!"); return; }
  currentUser=found; sessionStorage.setItem('app_current_user',JSON.stringify(found));
  if(remember) localStorage.setItem('remember_login',JSON.stringify({u,p,r})); else localStorage.removeItem('remember_login');
  
  if(found._key){ 
    window.fbUpdate(window.fbRef(window.db,'users/'+found._key),{status:'online'}); 
    setupPresence(found._key); 
    catatDeviceAktif(found._key);
  }
  
  document.getElementById('public-menu').classList.add('hidden');
  document.getElementById('private-menu').classList.remove('hidden');
  document.getElementById('app-section').classList.remove('hidden');
  inisialisasiSesiUI(); showPage('page-dashboard');
}

function handleLogout(){
  if(currentUser && currentUser._key) window.fbUpdate(window.fbRef(window.db,'users/'+currentUser._key),{status:'offline'});
  currentUser=null; sessionStorage.removeItem('app_current_user');
  document.getElementById('login-username').value=''; document.getElementById('login-password').value='';
  document.getElementById('app-section').classList.add('hidden');
  document.getElementById('public-menu').classList.remove('hidden');
  document.getElementById('private-menu').classList.add('hidden');
  showPage('page-landing');
  history.pushState({ page: 'page-landing' }, '', window.location.pathname);
}

window.onload = function() {
  const saved = localStorage.getItem('remember_login');
  if(saved) { try { const d=JSON.parse(saved); document.getElementById('login-username').value=d.u; document.getElementById('login-password').value=d.p; document.getElementById('login-role-select').value=d.r; document.getElementById('remember-me').checked=true; } catch(e){} }
};

function inisialisasiSesiUI(){
  const roleText = currentUser.role==='developer'?'Developer':(currentUser.role==='admin'?'Admin':'Siswa');
  document.getElementById('nav-user-role-label').innerText=`Sistem Informasi Kelas - ${roleText}`;
  const isDev = currentUser.role==='developer';
  const isAdminOrDev = currentUser.role==='admin'||isDev;
  document.getElementById('menu-akun-btn').classList.toggle('hidden',!isDev);
  document.getElementById('menu-inbox').classList.toggle('hidden',!isDev);
  document.getElementById('menu-helpdesk').classList.toggle('hidden',isDev);
  ['admin-piket-form','admin-foto-form'].forEach(id=>document.getElementById(id).classList.toggle('hidden',!isDev));
  document.getElementById('tabungan-admin-view').classList.toggle('hidden',!isAdminOrDev);
  document.getElementById('tabungan-siswa-view').classList.toggle('hidden',isAdminOrDev);
  updateClock(); updateNotifBadges();
}

function toggleDropdown(){document.getElementById('dots-dropdown').classList.toggle('show');}
window.onclick=function(e){if(!e.target.matches('.dots-btn')){const d=document.getElementById('dots-dropdown');if(d&&d.classList.contains('show'))d.classList.remove('show');}};

// ================= SHOW PAGE & HISTORY (BACK HP) =================
function showPage(pageId, isBackAction = false){
  if (!isBackAction) {
    if (pageId !== 'page-landing' && pageId !== 'page-login') {
      history.pushState({ page: pageId }, '', '#' + pageId);
    } else if (pageId === 'page-landing' || pageId === 'page-login') {
      history.pushState({ page: pageId }, '', window.location.pathname);
    }
  }

  document.querySelectorAll('.page-content').forEach(el=>el.classList.add('hidden'));
  const target = document.getElementById(pageId);
  if(!target) return;
  target.classList.remove('hidden');
  document.getElementById('dots-dropdown').classList.remove('show');

  if(!currentUser && pageId !== 'page-landing' && pageId !== 'page-login') {
    showPage('page-login', true); return;
  }
  if(currentUser && (pageId==='page-landing' || pageId==='page-login')) {
    showPage('page-dashboard', true); return;
  }

  if(pageId==='page-landing'){ initScrollReveal(); jalankanGacha(); initProgressBar(); }
  if(pageId==='page-dashboard')renderDashboard();
  if(pageId==='page-piket'){ renderPiket(); renderPilihanPiket(); }
  if(pageId==='page-foto')renderFotoPage();
  if(pageId==='page-tabungan')renderTabungan();
  if(pageId==='page-chat'){ renderChatUser(); markReadUser(currentUser.username); }
  if(pageId==='page-inbox'){ markReadDev(); renderInbox(); }
  if(pageId==='page-profil')renderProfil();
  if(pageId==='page-akun')renderTabelAkun();
}

window.addEventListener('popstate', function(event) {
  if (event.state && event.state.page) {
    showPage(event.state.page, true);
  } else {
    if (currentUser) {
      showPage('page-dashboard', true);
    } else {
      showPage('page-landing', true);
    }
  }
});

// ================= LANDING & DASHBOARD =================
function renderLandingPiket() {
  const c = document.getElementById('landing-piket-container'); if(!c) return;
  c.innerHTML = '';
  ['Senin','Selasa','Rabu','Kamis','Jumat'].forEach(hari => {
    const d = piket.find(p=>p.hari===hari); const a = d && d.anggota ? d.anggota : '';
    c.innerHTML += `<div class="piket-item reveal" style="flex-direction:column;align-items:flex-start;gap:8px;">
      <div class="piket-hari" style="width:100%;border-bottom:1px solid var(--border);padding-bottom:5px;">📌 ${hari}</div>
      <div style="display:flex;flex-direction:column;gap:5px;width:100%;">
        ${a ? a.split(',').map(n=>`<span style="color:var(--white);font-size:0.9rem;">• ${n.trim()}</span>`).join('') : '<span style="color:var(--dim);font-size:0.9rem;">Belum ada petugas</span>'}
      </div>
    </div>`;
  });
  initScrollReveal();
}

function renderDashboard(){
  const today=new Date(); const hariIni=today.toLocaleDateString('id-ID',{weekday:'long'});
  document.getElementById('piket-hari-ini-date').innerText=today.toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const list=document.getElementById('piket-hari-ini-list'); list.innerHTML='';
  const hariValid=['Senin','Selasa','Rabu','Kamis','Jumat'];
  if(!hariValid.includes(hariIni)){ list.innerHTML='<li style="color:var(--cream);">🎉 Hari ini libur, tidak ada piket</li>'; return; }
  const data=piket.find(p=>p.hari===hariIni);
  if(!data||!data.anggota.trim()){ list.innerHTML='<li style="color:var(--dim);">Belum ada petugas piket.</li>'; return; }
  data.anggota.split(',').forEach(nama=>{ const li=document.createElement('li'); li.innerText='• '+nama.trim(); li.style.color='var(--white)'; li.style.marginBottom='5px'; list.appendChild(li); });
}

function renderPiket(){
  const c=document.getElementById('piket-list-container'); c.innerHTML='';
  ['Senin','Selasa','Rabu','Kamis','Jumat'].forEach(hari=>{
    const d=piket.find(p=>p.hari===hari); const a=d&&d.anggota?d.anggota:'';
    c.innerHTML += `<div style="background:#14110f;padding:15px;border-radius:10px;margin-bottom:10px;border:1px solid var(--border);">
      <h4 style="color:var(--brown);margin-bottom:8px;">📌 ${hari}</h4>
      <div style="display:flex;flex-wrap:wrap;gap:8px;">
        ${a?a.split(',').map(n=>`<span style="background:var(--card2);padding:5px 10px;border-radius:5px;border:1px solid var(--brown);font-size:.85rem;color:var(--cream);">${n.trim()}</span>`).join(''):'<span style="color:var(--dim);font-size:.85rem;">Belum ada petugas</span>'}
      </div></div>`;
  });
}

function renderPilihanPiket() {
  const hari = document.getElementById('piket-hari').value;
  const c = document.getElementById('piket-siswa-list'); c.innerHTML='';
  const d = piket.find(p=>p.hari===hari);
  const terpilih = d ? d.anggota.split(',').map(n=>n.trim()) : [];
  const siswa = users.filter(u=>u.role==='siswa').sort((a,b)=>a.nama.localeCompare(b.nama));
  if(siswa.length===0){ c.innerHTML='<span style="color:var(--dim);font-size:.85rem;">Belum ada akun siswa terdaftar.</span>'; return; }
  siswa.forEach(s=>{ c.innerHTML += `<label style="display:flex;align-items:center;gap:8px;margin-bottom:8px;font-size:.85rem;color:var(--white);cursor:pointer;"><input type="checkbox" class="check-piket" value="${s.nama}" ${terpilih.includes(s.nama)?'checked':''}> ${s.nama}</label>`; });
}

function simpanPiket(){
  if(currentUser.role!=='developer')return;
  const h=document.getElementById('piket-hari').value;
  const sel=Array.from(document.querySelectorAll('.check-piket:checked')).map(c=>c.value);
  if(sel.length===0){ showAlert("Pilih minimal satu siswa untuk piket!"); return; }
  window.fbSet(window.fbRef(window.db,'piket/'+h),{hari:h,anggota:sel.join(', ')});
  showAlert("Jadwal piket "+h+" berhasil diperbarui!","✅ Berhasil");
}

// ================= FOTO =================
function renderFotoPage(){ document.getElementById('gdrive-button-link').href=driveLink; document.getElementById('input-gdrive-link').value=driveLink; }
function simpanDriveLink(){
  if(currentUser.role!=='developer')return;
  const l=document.getElementById('input-gdrive-link').value.trim();
  if(!l){ showAlert("Link tidak boleh kosong!"); return; }
  window.fbSet(window.fbRef(window.db,'settings/driveLink'), l); showAlert("Link berhasil diperbarui!","✅ Berhasil");
}

// ================= TABUNGAN & FILTER BULAN =================
function formatRupiah(n){ return new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',minimumFractionDigits:0}).format(n); }

function populateFilterBulan() {
  const select = document.getElementById('filter-bulan-tabungan');
  if (!select) return;
  const bulanSet = new Set();
  tabungan.forEach(t => {
    const parts = t.tanggal.split(' ')[0].split('/');
    if (parts.length === 3) bulanSet.add(`${parts[2]}-${parts[1]}`);
  });
  const bulanList = Array.from(bulanSet).sort().reverse();
  const currentVal = select.value || 'all';
  select.innerHTML = '<option value="all">Semua Bulan</option>';
  bulanList.forEach(b => {
    const [tahun, bulan] = b.split('-');
    const namaBulan = new Date(tahun, parseInt(bulan) - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    select.innerHTML += `<option value="${b}">${namaBulan}</option>`;
  });
  if (bulanList.includes(currentVal) || currentVal === 'all') select.value = currentVal;
}

function renderTabungan(){ if(currentUser.role==='siswa') renderTabunganSiswa(); else renderTabunganAdmin(); }

function renderTabunganAdmin(){
  populateFilterBulan();
  const filterBulan = document.getElementById('filter-bulan-tabungan')?.value || 'all';
  let dataFiltered = tabungan;
  if (filterBulan !== 'all') {
    dataFiltered = tabungan.filter(t => {
      const p = t.tanggal.split(' ')[0].split('/');
      return p.length === 3 && `${p[2]}-${p[1]}` === filterBulan;
    });
  }

  let saldo={}; users.forEach(u=>{if(u.role==='siswa')saldo[u.nama]=0;});
  dataFiltered.forEach(t=>{if(saldo[t.nama]!==undefined)saldo[t.nama]+=(t.jenis==='setor'?t.nominal:-t.nominal);});

  let total=0; Object.values(saldo).forEach(s=>total+=s);
  document.getElementById('total-semua-tabungan').innerText=formatRupiah(total);

  const sel=document.getElementById('tab-nama'); sel.innerHTML='';
  const ls=document.getElementById('list-siswa-tabungan'); ls.innerHTML='';
  const li=document.getElementById('list-siswa-iuran'); li.innerHTML='';
  
  Object.keys(saldo).forEach(nama=>{
    sel.innerHTML+=`<option value="${nama}">${nama}</option>`;
    ls.innerHTML+=`<div style="background:var(--card2);border:1px solid var(--border);border-radius:12px;padding:15px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;" onclick="lihatRincianTabungan('${nama}')"><span style="font-weight:bold;color:var(--white);">${nama}</span><span style="color:var(--cream);font-size:.85rem;font-weight:bold;">${formatRupiah(saldo[nama])}</span></div>`;
    li.innerHTML+=`<label style="display:flex;align-items:center;gap:8px;margin-bottom:8px;font-size:.85rem;color:var(--white);cursor:pointer;"><input type="checkbox" class="check-siswa" value="${nama}"> ${nama}</label>`;
  });
  
  if(selectedSiswaTabungan) lihatRincianTabungan(selectedSiswaTabungan);
}

function lihatRincianTabungan(nama){
  selectedSiswaTabungan=nama;
  const filterBulan = document.getElementById('filter-bulan-tabungan')?.value || 'all';
  let dataFiltered = tabungan.filter(t=>t.nama===nama);
  if (filterBulan !== 'all') {
    dataFiltered = dataFiltered.filter(t => {
      const p = t.tanggal.split(' ')[0].split('/');
      return p.length === 3 && `${p[2]}-${p[1]}` === filterBulan;
    });
  }

  document.getElementById('daftar-siswa-container').classList.add('hidden');
  document.getElementById('rincian-tabungan-container').classList.remove('hidden');
  document.getElementById('rincian-nama').innerText='Rincian Tabungan: '+nama + (filterBulan !== 'all' ? ' (Bulan Terpilih)' : '');

  let saldoBulan = 0;
  dataFiltered.forEach(t => { saldoBulan += (t.jenis==='setor' ? t.nominal : -t.nominal); });
  document.getElementById('rincian-saldo').innerText=formatRupiah(saldoBulan);

  const tb=document.getElementById('tabel-rincian-tabungan'); tb.innerHTML='';
  dataFiltered.forEach(item=>{
    const n=(item.jenis==='setor'?'+ ':'- ')+formatRupiah(item.nominal);
    const cls=item.jenis==='tarik'?'color:#ff6b6b;':'color:#8dd694;';
    const ket=item.keterangan?item.keterangan:(item.jenis==='setor'?'Nabung':'Tarik');
    const aksi=currentUser.role==='developer'?`<td data-label="Aksi"><button class="btn btn-danger btn-sm" onclick="hapusTransaksi('${item._key}')">Hapus</button></td>`:'';
    document.getElementById('th-aksi-tabungan').style.display=currentUser.role==='developer'?'table-cell':'none';
    tb.innerHTML+=`<tr><td data-label="Tanggal">${item.tanggal}</td><td data-label="Jenis">${item.jenis==='setor'?'Setor':'Tarik'}</td><td data-label="Nominal" style="${cls}font-weight:bold;">${n}</td><td data-label="Keterangan">${ket}</td>${aksi}</tr>`;
  });
}

function kembaliKeDaftar(){
  selectedSiswaTabungan=null;
  document.getElementById('daftar-siswa-container').classList.remove('hidden');
  document.getElementById('rincian-tabungan-container').classList.add('hidden');
  renderTabunganAdmin();
}
function tambahSetor(){
  const nama=document.getElementById('tab-nama').value; const nominal=parseInt(document.getElementById('tab-nominal').value);
  if(!nama||isNaN(nominal)||nominal<=0){ showAlert("Pilih siswa dan masukkan nominal!"); return; }
  const now=new Date(); const tgl=now.toLocaleDateString('id-ID')+' '+now.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'});
  window.fbSet(window.fbPush(window.fbRef(window.db,'tabungan')),{tanggal:tgl,nama,nominal,jenis:"setor",keterangan:""});
  document.getElementById('tab-nominal').value='';
}
function toggleFormIuran(){ const p=document.getElementById('form-iuran-panel'); p.style.display=p.style.display==='block'?'none':'block'; }
function togglePilihSemua(){ const c=document.getElementById('check-semua').checked; document.querySelectorAll('.check-siswa').forEach(x=>x.checked=c); }
function prosesIuran(){
  const ket=document.getElementById('iuran-ket').value.trim(); const nom=parseInt(document.getElementById('iuran-nominal').value);
  const sel=Array.from(document.querySelectorAll('.check-siswa:checked')).map(c=>c.value);
  if(!ket||isNaN(nom)||nom<=0||sel.length===0){ showAlert("Lengkapi data tarik dan pilih siswa!"); return; }
  const now=new Date(); const tgl=now.toLocaleDateString('id-ID')+' '+now.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'});
  sel.forEach(nama=>window.fbSet(window.fbPush(window.fbRef(window.db,'tabungan')),{tanggal:tgl,nama,keterangan:ket,nominal:nom,jenis:"tarik"}));
  document.getElementById('iuran-ket').value=''; document.getElementById('iuran-nominal').value=''; document.getElementById('check-semua').checked=false;
  document.querySelectorAll('.check-siswa').forEach(c=>c.checked=false); toggleFormIuran();
  showAlert("Penarikan diproses untuk "+sel.length+" siswa.","✅ Berhasil");
}

function renderTabunganSiswa(){
  populateFilterBulan();
  const filterBulan = document.getElementById('filter-bulan-tabungan')?.value || 'all';
  let dataFiltered = tabungan.filter(t=>t.nama===currentUser.nama);
  if (filterBulan !== 'all') {
    dataFiltered = dataFiltered.filter(t => {
      const p = t.tanggal.split(' ')[0].split('/');
      return p.length === 3 && `${p[2]}-${p[1]}` === filterBulan;
    });
  }

  let saldo = 0;
  dataFiltered.forEach(t => { saldo += (t.jenis==='setor' ? t.nominal : -t.nominal); });
  document.getElementById('total-saldo-siswa').innerText=formatRupiah(saldo);

  const tb=document.getElementById('tabel-siswa-sendiri'); tb.innerHTML='';
  dataFiltered.forEach(item=>{
    const n=(item.jenis==='setor'?'+ ':'- ')+formatRupiah(item.nominal);
    const cls=item.jenis==='tarik'?'color:#ff6b6b;':'color:#8dd694;';
    const ket=item.keterangan?item.keterangan:(item.jenis==='setor'?'Nabung':'Tarik');
    tb.innerHTML+=`<tr><td data-label="Tanggal">${item.tanggal}</td><td data-label="Jenis">${item.jenis==='setor'?'Setor':'Tarik'}</td><td data-label="Nominal" style="${cls}font-weight:bold;">${n}</td><td data-label="Keterangan">${ket}</td></tr>`;
  });
}

function hapusTransaksi(key){ if(currentUser.role!=='developer')return; if(confirm("Hapus transaksi ini?")) window.fbRemove(window.fbRef(window.db,'tabungan/'+key)); }
function exportCSV(){
  if(tabungan.length===0){ showAlert("Tidak ada data untuk diexport."); return; }
  let csv="Tanggal,Nama Siswa,Jenis,Nominal,Keterangan\n";
  tabungan.forEach(t=>{ csv+=`"${t.tanggal}","${t.nama}","${t.jenis}","${t.nominal}","${t.keterangan||''}"\n`; });
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});
  const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download="Data_Tabungan_12TKJ3.csv"; a.click();
}

// ================= IMPORT & AKUN =================
function importAkunSiswa(){
  if(currentUser.role!=='developer') return;
  const raw=document.getElementById('import-file').value.trim();
  if(!raw){ showAlert("Kolom import masih kosong!"); return; }
  let berhasil=0, gagal=0; const seen=new Set();
  raw.split('\n').forEach(line=>{
    if(!line.trim()) return;
    const p=line.split(',');
    if(p.length>=2){
      const nama=p[0].trim(), username=p[1].trim(), password=p[2]?p[2].trim():"123";
      if(users.some(u=>u.username===username)||seen.has(username)) gagal++;
      else { seen.add(username); window.fbSet(window.fbPush(window.fbRef(window.db,'users')),{nama,username,password,role:"siswa",status:"offline"}); berhasil++; }
    } else gagal++;
  });
  showAlert(`Import selesai!\nBerhasil: ${berhasil}\nGagal/Duplikat: ${gagal}`,"✅ Import Selesai");
  document.getElementById('import-file').value='';
}

function renderTabelAkun(){
  if(currentUser.role!=='developer')return;
  const tb=document.getElementById('tabel-akun-body'); tb.innerHTML='';
  users.forEach(u=>{
    const br=u.role==='admin'?'<span style="color:var(--brown);font-weight:bold;">Admin</span>':(u.role==='developer'?'<span style="color:#ff6b6b;font-weight:bold;">Developer</span>':'<span style="color:var(--cream);">Siswa</span>');
    const bs=u.status==='online'?'<span style="color:#8dd694;font-weight:bold;">Online</span>':'<span style="color:var(--dim);">Offline</span>';
    const jmlDevice = u.devices ? Object.keys(u.devices).length : 0;

    tb.innerHTML+=`<tr>
      <td data-label="Nama">${u.nama}</td>
      <td data-label="Username">${u.username}</td>
      <td data-label="Password">${u.password}</td>
      <td data-label="Role">${br}</td>
      <td data-label="Status">${bs} <span style="font-size:0.75rem;color:var(--brown);">(${jmlDevice} device)</span></td>
      <td data-label="Aksi">
        <button class="btn btn-primary btn-sm" onclick="editAkun('${u._key}')">Edit</button> 
        <button class="btn btn-danger btn-sm" onclick="hapusAkun('${u._key}')">Hapus</button>
        <button class="btn btn-secondary btn-sm" onclick="lihatDevice('${u._key}')">📱 Device</button>
      </td>
    </tr>`;
  });
}

function lihatDevice(userKey) {
  const user = users.find(x => x._key === userKey);
  if (!user) return;
  
  let htmlContent = '';
  if (user.devices && Object.keys(user.devices).length > 0) {
    htmlContent += `<div style="text-align:left; max-height: 250px; overflow-y: auto; padding-right: 5px;">`;
    Object.keys(user.devices).forEach((devId) => {
      const dev = user.devices[devId];
      const waktu = new Date(dev.waktuTerakhirAktif).toLocaleString('id-ID');
      
      htmlContent += `
        <div style="background:rgba(255,255,255,0.05); padding:10px; border-radius:8px; margin-bottom:10px; display:flex; justify-content:space-between; align-items:center; gap:10px;">
          <div>
            <div style="color:var(--white); font-size:0.9rem; font-weight:bold;">📱 ${dev.namaDevice}</div>
            <div style="color:var(--dim); font-size:0.75rem;">Aktif: ${waktu}</div>
          </div>
          <button onclick="hapusDevice('${userKey}', '${devId}')" style="background:#7a2e2e; color:#fae3e3; border:1px solid #9e3c3c; padding:5px 10px; border-radius:5px; cursor:pointer; font-size:0.75rem; white-space:nowrap;">
            ❌ Hapus
          </button>
        </div>
      `;
    });
    htmlContent += `</div>`;
  } else {
    htmlContent = `<p style="color:var(--dim); font-size:0.9rem;">Belum ada data device untuk akun ${user.nama}.</p>`;
  }

  document.getElementById('alert-title').innerText = `📱 Device: ${user.nama}`;
  document.getElementById('alert-message').innerHTML = htmlContent;
  document.getElementById('custom-alert').classList.add('show');
}

function hapusDevice(userKey, deviceId) {
  if(!currentUser || currentUser.role !== 'developer') return;
  if(confirm("Keluarkan device ini dari akun?")) {
    window.fbRemove(window.fbRef(window.db, 'users/' + userKey + '/devices/' + deviceId));
    tutupAlert();
    setTimeout(() => lihatDevice(userKey), 300); 
  }
}

function simpanAkun(){
  if(currentUser.role!=='developer')return;
  const n=document.getElementById('akun-nama').value.trim();
  const u=document.getElementById('akun-username').value.trim();
  const p=document.getElementById('akun-password').value.trim();
  const r=document.getElementById('akun-role').value;
  const key=document.getElementById('edit-akun-index').value;
  if(!n||!u||!p){ showAlert("Semua kolom wajib diisi!"); return; }
  if(key==='-1'){
    if(users.some(x=>x.username===u)){ showAlert("Username sudah digunakan!"); return; }
    window.fbSet(window.fbPush(window.fbRef(window.db,'users')),{nama:n,username:u,password:p,role:r,status:"offline"});
  } else window.fbUpdate(window.fbRef(window.db,'users/'+key),{nama:n,username:u,password:p,role:r});
  resetFormAkun();
}
function editAkun(key){
  const u=users.find(x=>x._key===key); if(!u)return;
  document.getElementById('form-akun-title').innerText="Edit Akun"; document.getElementById('edit-akun-index').value=key;
  document.getElementById('akun-nama').value=u.nama; document.getElementById('akun-username').value=u.username; document.getElementById('akun-password').value=u.password; document.getElementById('akun-role').value=u.role;
  document.getElementById('btn-batal-edit').classList.remove('hidden');
}
function hapusAkun(key){
  if(currentUser.role!=='developer')return;
  const u=users.find(x=>x._key===key); if(!u)return;
  if(u.username===currentUser.username){ showAlert("Tidak dapat hapus akun aktif!"); return; }
  if(confirm(`Hapus akun "${u.nama}"?`)) window.fbRemove(window.fbRef(window.db,'users/'+key));
}
function resetFormAkun(){
  document.getElementById('form-akun-title').innerText="Buat Akun Baru"; document.getElementById('edit-akun-index').value="-1";
  document.getElementById('akun-nama').value=''; document.getElementById('akun-username').value=''; document.getElementById('akun-password').value=''; document.getElementById('akun-role').value='siswa'; document.getElementById('btn-batal-edit').classList.add('hidden');
}

// ================= CHAT =================
function startPress(key){ pressTimer=setTimeout(()=>{ if(confirm("Hapus pesan ini?")) window.fbRemove(window.fbRef(window.db,'chats/'+key)); },600); }
function cancelPress(){ clearTimeout(pressTimer); }

function renderChatUser(){
  const b=document.getElementById('chat-messages-user'); if(!b)return; b.innerHTML='';
  chats.filter(c=>c.username===currentUser.username).sort((a,b)=>new Date(a.waktu)-new Date(b.waktu)).forEach(c=>{
    const isDev=c.sender==='dev'; const d=document.createElement('div');
    d.className=`chat-bubble ${isDev?'other':'own'}`;
    d.innerHTML=`<div class="chat-meta"><strong>${isDev?'Developer':currentUser.nama}</strong> <span>${c.jam}</span></div><div>${c.pesan}</div>`;
    d.onmousedown=()=>{ if(!isDev) startPress(c._key); }; d.onmouseup=cancelPress; d.onmouseleave=cancelPress;
    d.ontouchstart=()=>{ if(!isDev) startPress(c._key); }; d.ontouchend=cancelPress;
    b.appendChild(d);
  });
  b.scrollTop=b.scrollHeight;
}
function kirimPesanUser(){
  const i=document.getElementById('chat-input-user'); const p=i.value.trim(); if(!p)return;
  const now=new Date(); const jam=now.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'});
  window.fbSet(window.fbPush(window.fbRef(window.db,'chats')),{username:currentUser.username,nama:currentUser.nama,pesan:p,jam,waktu:now.toISOString(),sender:currentUser.username,readByDev:false,readByUser:true});
  i.value='';
}
function hapusRoomChatUser(){
  if(!confirm("Hapus seluruh percakapan Anda dengan Developer?")) return;
  chats.filter(c=>c.username===currentUser.username).forEach(c=>window.fbRemove(window.fbRef(window.db,'chats/'+c._key)));
  showAlert("Room chat berhasil dihapus.","✅ Berhasil");
}
function renderInbox(){
  const l=document.getElementById('inbox-list'); if(!l)return; l.innerHTML='';
  const g={};
  chats.forEach(c=>{
    if(c.sender!=='dev'){
      if(!g[c.username]) g[c.username]={nama:c.nama,lastMsg:c.pesan,count:0,unread:0};
      g[c.username].lastMsg=c.pesan; g[c.username].count++; if(!c.readByDev) g[c.username].unread++;
    }
  });
  const keys=Object.keys(g);
  if(keys.length===0){ l.innerHTML='<p style="color:var(--dim);">Belum ada pesan masuk.</p>'; return; }
  keys.forEach(u=>{
    const d=g[u];
    const badge=d.unread>0?`<div style="background:#7a2e2e;color:#fae3e3;padding:4px 8px;border-radius:5px;font-size:.7rem;font-weight:bold;">${d.unread} Baru</div>`:`<div style="background:var(--card2);padding:4px 8px;border-radius:5px;font-size:.7rem;">${d.count} Pesan</div>`;
    l.innerHTML+=`<div class="inbox-item" onclick="bukaChatDev('${u}','${d.nama}')"><div style="display:flex;flex-direction:column;gap:4px;"><span style="font-weight:bold;color:var(--brown);">${d.nama} (${u})</span><span style="font-size:.8rem;color:var(--dim);">${d.lastMsg}</span></div>${badge}</div>`;
  });
}
function bukaChatDev(u,nama){
  selectedChatUser=u;
  document.getElementById('inbox-list').classList.add('hidden');
  document.getElementById('chat-dev-view').classList.remove('hidden');
  document.getElementById('chat-dev-title').innerText='Chat dengan '+nama;
  markReadDev(); renderChatDev();
}
function kembaliKeInbox(){
  selectedChatUser=null;
  document.getElementById('inbox-list').classList.remove('hidden');
  document.getElementById('chat-dev-view').classList.add('hidden');
  renderInbox();
}
function renderChatDev(){
  if(!selectedChatUser)return;
  const b=document.getElementById('chat-messages-dev'); b.innerHTML='';
  chats.filter(c=>c.username===selectedChatUser).sort((a,b)=>new Date(a.waktu)-new Date(b.waktu)).forEach(c=>{
    const isDev=c.sender==='dev'; const d=document.createElement('div');
    d.className=`chat-bubble ${isDev?'own':'other'}`;
    d.innerHTML=`<div class="chat-meta"><strong>${isDev?'Anda (Dev)':c.nama}</strong> <span>${c.jam}</span></div><div>${c.pesan}</div>`;
    d.onmousedown=()=>startPress(c._key); d.onmouseup=cancelPress; d.onmouseleave=cancelPress;
    d.ontouchstart=()=>startPress(c._key); d.ontouchend=cancelPress;
    b.appendChild(d);
  });
  b.scrollTop=b.scrollHeight;
}
function kirimPesanDev(){
  if(!selectedChatUser)return;
  const i=document.getElementById('chat-input-dev'); const p=i.value.trim(); if(!p)return;
  const t=users.find(u=>u.username===selectedChatUser);
  const now=new Date(); const jam=now.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'});
  window.fbSet(window.fbPush(window.fbRef(window.db,'chats')),{username:selectedChatUser,nama:t?t.nama:'User',pesan:p,jam,waktu:now.toISOString(),sender:'dev',readByDev:true,readByUser:false});
  i.value='';
}
function hapusRoomChatDev(){
  if(!selectedChatUser)return;
  if(!confirm("Hapus seluruh percakapan dengan user ini?")) return;
  chats.filter(c=>c.username===selectedChatUser).forEach(c=>window.fbRemove(window.fbRef(window.db,'chats/'+c._key)));
  showAlert("Room chat berhasil dihapus.","✅ Berhasil"); kembaliKeInbox();
}

// ================= PROFIL =================
function renderProfil(){ document.getElementById('profil-username').value=currentUser.username; document.getElementById('profil-password').value=''; }
function simpanProfil(){
  const nu=document.getElementById('profil-username').value.trim();
  const np=document.getElementById('profil-password').value.trim();
  if(!nu){ showAlert("Username tidak boleh kosong!"); return; }
  if(nu!==currentUser.username && users.some(u=>u.username===nu)){ showAlert("Username sudah dipakai orang lain!"); return; }
  const upd={username:nu}; if(np) upd.password=np;
  window.fbUpdate(window.fbRef(window.db,'users/'+currentUser._key),upd);
  currentUser.username=nu; if(np) currentUser.password=np;
  sessionStorage.setItem('app_current_user',JSON.stringify(currentUser));
  showAlert("Profil berhasil diperbarui!","✅ Berhasil"); renderProfil();
}

// ================= ENTER UNTUK LOGIN & CHAT =================
document.addEventListener('keydown', function(event) {
  if (event.key === 'Enter') {
    const lp = document.getElementById('page-login');
    if (lp && !lp.classList.contains('hidden')) { handleLogin(); event.preventDefault(); return; }
    if (document.activeElement === document.getElementById('chat-input-user')) { kirimPesanUser(); event.preventDefault(); return; }
    if (document.activeElement === document.getElementById('chat-input-dev')) { kirimPesanDev(); event.preventDefault(); return; }
  }
});
