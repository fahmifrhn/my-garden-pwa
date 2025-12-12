import { useState, useEffect, useRef } from 'react';
import { 
  addPlantToDB, getAllPlants, updatePlantInDB, deletePlantFromDB,
  addInventoryToDB, getAllInventory, updateInventoryInDB, deleteInventoryFromDB,
  clearAllData 
} from './db';

function App() {
  // --- STATE UTAMA ---
  const [plants, setPlants] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [view, setView] = useState('dashboard'); 
  const [activePlant, setActivePlant] = useState(null);
  
  // --- SYSTEM & THEME ---
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('theme') === 'dark');
  const fileInputRef = useRef(null);

  // --- CALENDAR STATE ---
  const [calDate, setCalDate] = useState(new Date());
  const [selectedDayEvents, setSelectedDayEvents] = useState(null);

  // --- HARVEST STATE (BARU) ---
  const [isHarvesting, setIsHarvesting] = useState(false);
  const [harvestInput, setHarvestInput] = useState({ qty: '', unit: 'gram' });

  // --- FORM STATE ---
  const [plantForm, setPlantForm] = useState({
    isBatch: false, name: '', variety: '', type: 'Sayur', location: '', sunlight: 'Full Sun',
    stage: 'Penyemaian', waterInterval: 1, fertilizerInterval: 14,
    lastWatered: new Date().toISOString().split('T')[0],
    lastFertilized: new Date().toISOString().split('T')[0],
    sowingDate: new Date().toISOString().split('T')[0],
    transplantDateTarget: '', harvestDateEstimate: '', medium: 'Tanah', 
    seedCount: 0, sproutCount: 0, photo: null, notes: '',
    harvests: [] // Array untuk simpan riwayat panen
  });
  
  const [invForm, setInvForm] = useState({ name: '', category: 'Benih', qty: 1, unit: 'Biji' });

  // --- EFFECT ---
  useEffect(() => {
    localStorage.setItem('theme', darkMode ? 'dark' : 'light');
    document.body.style.backgroundColor = darkMode ? '#121212' : '#f4f4f9';
    document.body.style.color = darkMode ? '#e0e0e0' : '#333';
  }, [darkMode]);

  useEffect(() => {
    if ('Notification' in window && Notification.permission !== 'granted') Notification.requestPermission();
    loadData();
  }, []);

  const loadData = async () => {
    const pData = await getAllPlants();
    setPlants(pData.sort((a, b) => checkIsDue(b) - checkIsDue(a)));
    const iData = await getAllInventory();
    setInventory(iData);
  };

  // --- LOGIC HELPERS ---
  const checkIsDue = (plant) => isDue(plant.lastWatered, plant.waterInterval) || isDue(plant.lastFertilized, plant.fertilizerInterval);
  
  const isDue = (lastDate, interval) => {
    if (!lastDate) return true;
    const diffDays = Math.floor((new Date().setHours(0,0,0,0) - new Date(lastDate).setHours(0,0,0,0)) / (86400000));
    return diffDays >= parseInt(interval);
  };

  const getEventsForDate = (dateObj) => {
    const events = [];
    const dateStr = dateObj.toISOString().split('T')[0];
    plants.forEach(p => {
      const lastW = new Date(p.lastWatered); lastW.setHours(0,0,0,0);
      const diffW = Math.floor((dateObj - lastW) / (86400000));
      if (diffW > 0 && diffW % p.waterInterval === 0) events.push({ type: 'water', plant: p.name });
      const lastF = new Date(p.lastFertilized); lastF.setHours(0,0,0,0);
      const diffF = Math.floor((dateObj - lastF) / (86400000));
      if (diffF > 0 && diffF % p.fertilizerInterval === 0) events.push({ type: 'fert', plant: p.name });
      if (p.transplantDateTarget === dateStr) events.push({ type: 'move', plant: p.name });
      if (p.harvestDateEstimate === dateStr) events.push({ type: 'harvest-est', plant: p.name });
      // Cek riwayat panen
      if (p.harvests) {
        p.harvests.forEach(h => {
          if (h.date === dateStr) events.push({ type: 'harvest-done', plant: `${p.name} (${h.qty}${h.unit})` });
        });
      }
    });
    return events;
  };

  // --- ACTION HANDLERS ---
  const handleExport = async () => {
    const backupData = { version: 1, date: new Date().toISOString(), plants: await getAllPlants(), inventory: await getAllInventory() };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `Backup-Kebun-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
    alert('✅ Backup berhasil didownload!');
  };

  const handleImportTrigger = () => { if(confirm('⚠️ Data lama akan dihapus. Lanjutkan?')) fileInputRef.current.click(); };
  
  const handleFileChange = (event) => {
    const file = event.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const data = JSON.parse(e.target.result);
        await clearAllData();
        for (const p of data.plants) { const { id, ...c } = p; await addPlantToDB(c); }
        for (const i of data.inventory) { const { id, ...c } = i; await addInventoryToDB(c); }
        await loadData(); alert('🎉 Restore Berhasil!'); setView('dashboard');
      } catch (err) { alert('❌ Gagal: ' + err.message); }
    };
    reader.readAsText(file); event.target.value = null;
  };

  const handlePlantSubmit = async (e) => {
    e.preventDefault();
    await addPlantToDB({ ...plantForm, dateAdded: new Date() });
    await loadData();
    setPlantForm({
      isBatch: false, name: '', variety: '', type: 'Sayur', location: '', sunlight: 'Full Sun',
      stage: 'Penyemaian', waterInterval: 1, fertilizerInterval: 14,
      lastWatered: new Date().toISOString().split('T')[0], lastFertilized: new Date().toISOString().split('T')[0],
      sowingDate: new Date().toISOString().split('T')[0], transplantDateTarget: '', harvestDateEstimate: '',
      medium: 'Tanah', seedCount: 0, sproutCount: 0, photo: null, notes: '', harvests: []
    });
    setView('list');
  };

  const performAction = async (plant, action) => {
    const today = new Date().toISOString().split('T')[0];
    let updates = {};
    if (action === 'water') updates = { lastWatered: today };
    if (action === 'fertilize') updates = { lastFertilized: today };
    if (action === 'transplant') updates = { stage: 'Pertumbuhan Vegetatif' };
    const updated = { ...plant, ...updates };
    await updatePlantInDB(updated);
    if (activePlant?.id === plant.id) setActivePlant(updated);
    loadData();
  };

  // --- LOGIC PANEN BARU ---
  const saveHarvest = async () => {
    if(!harvestInput.qty) return alert('Isi jumlah panen!');
    const newRecord = {
      date: new Date().toISOString().split('T')[0],
      qty: harvestInput.qty,
      unit: harvestInput.unit
    };
    // Tambahkan ke array harvests (buat array baru jika belum ada)
    const currentHarvests = activePlant.harvests || [];
    const updatedPlant = { 
      ...activePlant, 
      harvests: [newRecord, ...currentHarvests], // Tambah di paling atas
      stage: 'Panen' // Update status
    };
    
    await updatePlantInDB(updatedPlant);
    setActivePlant(updatedPlant);
    loadData();
    setIsHarvesting(false);
    setHarvestInput({ qty: '', unit: 'gram' });
    alert('🎉 Panen berhasil dicatat!');
  };

  // --- INVENTORY ---
  const handleInvSubmit = async (e) => {
    e.preventDefault(); await addInventoryToDB(invForm); loadData();
    setInvForm({ name: '', category: 'Benih', qty: 1, unit: 'Biji' });
  };
  const deleteInvItem = async (id) => { if(confirm('Hapus item?')) { await deleteInventoryFromDB(id); loadData(); } };

  // --- STYLING ---
  const colors = {
    card: darkMode ? '#1e1e1e' : '#ffffff',
    text: darkMode ? '#e0e0e0' : '#333333',
    subText: darkMode ? '#aaaaaa' : '#666666',
    border: darkMode ? '#333333' : '#eeeeee',
    inputBg: darkMode ? '#2d2d2d' : '#ffffff',
    primary: '#2e7d32', navActive: '#2e7d32', navInactive: darkMode ? '#333333' : '#f1f1f1',
    accentBlue: '#29b6f6', accentOrange: '#ffa726', danger: '#ef5350', gold: '#ffd700'
  };

  const s = {
    container: { maxWidth: '600px', margin: '0 auto', padding: '15px', paddingBottom: '80px', fontFamily: 'sans-serif', color: colors.text },
    header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' },
    card: { background: colors.card, padding: '20px', borderRadius: '15px', border: darkMode ? '1px solid #333' : 'none', boxShadow: darkMode?'none':'0 2px 8px rgba(0,0,0,0.05)', color: colors.text, marginBottom: '15px' },
    cardItem: { display: 'flex', gap: '15px', alignItems: 'center', background: colors.card, padding: '10px', borderRadius: '10px', border: darkMode ? '1px solid #333' : '1px solid #eee', cursor: 'pointer', marginBottom: '10px' },
    btn: { background: colors.primary, color: 'white', border: 'none', padding: '12px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' },
    btnSec: { background: darkMode ? '#333' : '#eee', color: colors.text, border: 'none', padding: '8px 12px', borderRadius: '5px', cursor: 'pointer' },
    btnDanger: { background: '#ffebee', color: colors.danger, border: 'none', padding: '8px', borderRadius: '5px', cursor: 'pointer' },
    input: { padding: '12px', borderRadius: '8px', border: `1px solid ${colors.border}`, background: colors.inputBg, color: colors.text, width: '100%', boxSizing: 'border-box', fontSize: '14px' },
    label: { display: 'block', marginBottom: '5px', fontSize: '12px', fontWeight: 'bold', color: colors.subText },
    row: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '15px' },
    sectionTitle: { borderBottom: `1px solid ${colors.border}`, paddingBottom: '5px', marginBottom: '15px', fontSize: '14px', fontWeight: 'bold', color: colors.primary, textTransform: 'uppercase', letterSpacing: '1px' },
    tabActive: { padding: '8px 12px', border: 'none', background: colors.navActive, color: 'white', borderRadius: '20px', fontWeight: 'bold', cursor: 'pointer', whiteSpace: 'nowrap', fontSize:'13px' },
    tabInactive: { padding: '8px 12px', border: 'none', background: colors.navInactive, color: colors.subText, borderRadius: '20px', cursor: 'pointer', whiteSpace: 'nowrap', fontSize:'13px' },
    calCell: { height: '50px', display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer', borderRadius: '5px', paddingTop:'5px' }
  };

  const renderCalendar = () => {
    const year = calDate.getFullYear(); const month = calDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay(); const daysInMonth = new Date(year, month + 1, 0).getDate();
    const days = [];
    for (let i = 0; i < firstDay; i++) days.push(<div key={`empty-${i}`}></div>);
    for (let d = 1; d <= daysInMonth; d++) {
      const curr = new Date(year, month, d); const isToday = new Date().toDateString() === curr.toDateString();
      const evs = getEventsForDate(curr);
      days.push(
        <div key={d} onClick={() => setSelectedDayEvents({ date: curr, events: evs })} style={{...s.calCell, background: isToday ? (darkMode?'#0d47a1':'#e3f2fd') : colors.card, border: isToday ? '1px solid #2196f3' : `1px solid ${colors.border}`}}>
          <span style={{fontSize: '12px', fontWeight: isToday?'bold':'normal'}}>{d}</span>
          <div style={{display:'flex', gap:'2px', marginTop:'2px'}}>
            {evs.some(e=>e.type==='harvest-done') && <span style={{width:'6px',height:'6px',borderRadius:'50%',background:colors.gold}}></span>}
            {evs.some(e=>['move','sow','harvest-est'].includes(e.type)) && <span style={{width:'6px',height:'6px',borderRadius:'50%',background:'red'}}></span>}
            {evs.some(e=>e.type==='water') && <span style={{width:'6px',height:'6px',borderRadius:'50%',background:colors.accentBlue}}></span>}
          </div>
        </div>
      );
    }
    return days;
  };

  return (
    <div style={s.container}>
      <header style={s.header}>
        <h1 style={{margin:0, fontSize:'22px'}}>🌱 MyGarden</h1>
        <div style={{display:'flex', gap:'10px'}}>
           <button onClick={() => setDarkMode(!darkMode)} style={{background:'transparent', border:'none', fontSize:'20px', cursor:'pointer'}}>{darkMode ? '☀️' : '🌙'}</button>
           <button onClick={() => setView('settings')} style={{background:'transparent', border:'none', fontSize:'20px', cursor:'pointer'}}>⚙️</button>
        </div>
      </header>

      <div style={{display: 'flex', gap: '5px', marginBottom: '15px', overflowX: 'auto', paddingBottom:'5px'}}>
        {['dashboard', 'calendar', 'list', 'inventory', 'form'].map(v => (
          <button key={v} onClick={() => setView(v)} style={view===v ? s.tabActive : s.tabInactive}>
            {v === 'dashboard' ? '🏠 Home' : v === 'calendar' ? '📅 Kalender' : v === 'list' ? '🌿 Tanaman' : v === 'inventory' ? '📦 Gudang' : '+ Tanam'}
          </button>
        ))}
      </div>

      {view === 'dashboard' && (
        <div>
           {plants.filter(p => p.isBatch && p.transplantDateTarget && new Date() >= new Date(p.transplantDateTarget) && p.stage === 'Penyemaian').map(p => (
             <div key={p.id} style={{padding:'10px', background:'#fff3cd', borderLeft:'5px solid #ffc107', borderRadius:'5px', marginBottom:'10px', color:'black'}}>⚠️ <strong>{p.name}</strong> waktunya pindah tanam!</div>
           ))}
           <div style={s.card}>
             <h3 style={{marginTop:0}}>Status Kebun</h3>
             <p>Total Tanaman: <strong>{plants.length}</strong></p>
             <p>Total Panen (Kali): <strong>{plants.reduce((acc, curr) => acc + (curr.harvests?.length || 0), 0)}</strong></p>
           </div>
           <div style={s.card}>
             <h3 style={{margin:'0 0 10px 0'}}>📅 Tugas Hari Ini</h3>
             {plants.filter(checkIsDue).length === 0 ? <p style={{color:colors.subText}}>Semua aman.</p> : 
               plants.filter(checkIsDue).map(p => (
                 <div key={p.id} style={{display:'flex', justifyContent:'space-between', alignItems:'center', borderBottom:`1px solid ${colors.border}`, padding:'10px 0'}}>
                   <span>{p.name}</span>
                   <div style={{display:'flex', gap:'5px'}}>
                     {isDue(p.lastWatered, p.waterInterval) && <button onClick={() => performAction(p, 'water')} style={{...s.btn, background:colors.accentBlue, padding:'5px 10px'}}>💧</button>}
                     {isDue(p.lastFertilized, p.fertilizerInterval) && <button onClick={() => performAction(p, 'fertilize')} style={{...s.btn, background:colors.accentOrange, padding:'5px 10px'}}>💊</button>}
                   </div>
                 </div>
               ))
             }
           </div>
        </div>
      )}

      {view === 'calendar' && (
        <div>
          <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'10px'}}>
            <button onClick={() => setCalDate(new Date(calDate.getFullYear(), calDate.getMonth()-1, 1))} style={s.btnSec}>&lt;</button>
            <h3 style={{margin:0}}>{calDate.toLocaleString('id-ID', { month: 'long', year: 'numeric' })}</h3>
            <button onClick={() => setCalDate(new Date(calDate.getFullYear(), calDate.getMonth()+1, 1))} style={s.btnSec}>&gt;</button>
          </div>
          <div style={{display:'grid', gridTemplateColumns:'repeat(7, 1fr)', gap:'5px'}}> {renderCalendar()} </div>
          {selectedDayEvents && (
            <div style={{marginTop:'20px', padding:'15px', background: darkMode?'#222':'#f9f9f9', borderRadius:'10px', border:`1px solid ${colors.border}`}}>
              <h4 style={{marginTop:0}}>Jadwal: {selectedDayEvents.date.toLocaleDateString('id-ID')}</h4>
              {selectedDayEvents.events.length === 0 ? <p>Kosong.</p> : (
                <ul style={{paddingLeft:'20px', margin:0}}>
                  {selectedDayEvents.events.map((ev, idx) => (
                    <li key={idx}>
                      {ev.type === 'harvest-done' ? '✅ Panen: ' : ev.type === 'water' ? '💧 ' : ev.type === 'fert' ? '💊 ' : '🚜 '} 
                      <strong>{ev.plant}</strong>
                    </li>
                  ))}
                </ul>
              )}
              <button onClick={() => setSelectedDayEvents(null)} style={{marginTop:'10px', width:'100%', ...s.btnSec}}>Tutup</button>
            </div>
          )}
        </div>
      )}

      {view === 'list' && (
        <div style={{ display: 'grid', gap: '10px' }}>
          {plants.map(p => (
            <div key={p.id} onClick={() => { setActivePlant(p); setView('detail'); setIsHarvesting(false); }} style={s.cardItem}>
              {p.photo && <img src={URL.createObjectURL(p.photo)} style={{width:'50px', height:'50px', objectFit:'cover', borderRadius:'8px'}} />}
              <div><strong>{p.name}</strong><br/><small style={{color:colors.subText}}>{p.stage}</small></div>
            </div>
          ))}
        </div>
      )}

      {view === 'form' && (
        <form onSubmit={handlePlantSubmit} style={s.card}>
          <h2 style={{marginTop:0, marginBottom:'20px'}}>🌱 Tanam Baru</h2>
          <div style={s.sectionTitle}>1. Informasi</div>
          <div style={s.row}>
            <div><label style={s.label}>Nama</label><input required value={plantForm.name} onChange={e => setPlantForm({...plantForm, name: e.target.value})} placeholder="Cth: Cabai" style={s.input}/></div>
            <div><label style={s.label}>Varietas</label><input value={plantForm.variety} onChange={e => setPlantForm({...plantForm, variety: e.target.value})} placeholder="Cth: Rawit" style={s.input}/></div>
          </div>
          <div style={s.row}>
            <div><label style={s.label}>Kategori</label><select value={plantForm.type} onChange={e => setPlantForm({...plantForm, type: e.target.value})} style={s.input}><option>Sayur</option><option>Buah</option><option>Bunga</option></select></div>
            <div><label style={s.label}>Batch Semai?</label><div style={{padding:'10px', background: darkMode?'#333':'#f0f4c3', borderRadius:'8px', fontSize:'13px'}}><input type="checkbox" checked={plantForm.isBatch} onChange={e => setPlantForm({...plantForm, isBatch: e.target.checked})} /> Ya</div></div>
          </div>
          <div style={s.sectionTitle}>2. Lingkungan</div>
          <div style={s.row}>
             <div><label style={s.label}>Lokasi</label><input value={plantForm.location} onChange={e => setPlantForm({...plantForm, location: e.target.value})} placeholder="Rak 1" style={s.input}/></div>
             <div><label style={s.label}>Cahaya</label><select value={plantForm.sunlight} onChange={e => setPlantForm({...plantForm, sunlight: e.target.value})} style={s.input}><option>Full Sun</option><option>Partial Shade</option></select></div>
          </div>
          <div style={s.sectionTitle}>3. Jadwal</div>
          <div style={s.row}>
             <div><label style={s.label}>Siram (Hari)</label><input type="number" min="1" value={plantForm.waterInterval} onChange={e => setPlantForm({...plantForm, waterInterval: e.target.value})} style={s.input}/></div>
             <div><label style={s.label}>Pupuk (Hari)</label><input type="number" min="1" value={plantForm.fertilizerInterval} onChange={e => setPlantForm({...plantForm, fertilizerInterval: e.target.value})} style={s.input}/></div>
          </div>
          <div style={{marginBottom:'15px'}}><label style={s.label}>Estimasi Panen</label><input type="date" value={plantForm.harvestDateEstimate} onChange={e => setPlantForm({...plantForm, harvestDateEstimate: e.target.value})} style={s.input}/></div>
          {plantForm.isBatch && <div style={{marginBottom:'15px'}}><label style={s.label}>Target Pindah</label><input type="date" value={plantForm.transplantDateTarget} onChange={e => setPlantForm({...plantForm, transplantDateTarget: e.target.value})} style={s.input}/></div>}
          <div style={{marginBottom:'20px'}}><label style={s.label}>Foto</label><input type="file" onChange={e => setPlantForm({...plantForm, photo: e.target.files[0]})} style={{color:colors.text}} /></div>
          <button type="submit" style={{...s.btn, width:'100%'}}>Simpan</button>
        </form>
      )}

      {view === 'inventory' && (
        <div>
          <form onSubmit={handleInvSubmit} style={{...s.card, marginBottom:'15px'}}>
            <h4 style={{marginTop:0}}>+ Stok Barang</h4>
            <div style={{display:'flex', gap:'5px', marginBottom:'5px'}}>
              <input required placeholder="Nama" value={invForm.name} onChange={e => setInvForm({...invForm, name: e.target.value})} style={{...s.input, flex:2}} />
              <select value={invForm.category} onChange={e => setInvForm({...invForm, category: e.target.value})} style={{...s.input, flex:1}}><option>Benih</option><option>Pupuk</option><option>Media</option></select>
            </div>
            <div style={{display:'flex', gap:'5px'}}>
              <input type="number" placeholder="Qty" value={invForm.qty} onChange={e => setInvForm({...invForm, qty: e.target.value})} style={{...s.input, flex:1}} />
              <input placeholder="Sat" value={invForm.unit} onChange={e => setInvForm({...invForm, unit: e.target.value})} style={{...s.input, flex:1}} />
              <button type="submit" style={{...s.btnSec, flex:1}}>Save</button>
            </div>
          </form>
          <div style={{display:'flex', flexDirection:'column', gap:'8px'}}>
            {inventory.map(i => (
              <div key={i.id} style={{display:'flex', justifyContent:'space-between', alignItems:'center', background:colors.card, padding:'10px', borderRadius:'8px', borderBottom:`1px solid ${colors.border}`}}>
                <div style={{flex:1}}>
                  <strong>{i.name}</strong> <br/>
                  <small style={{color:colors.subText}}>({i.category})</small>
                </div>
                <div style={{display:'flex', alignItems:'center', gap:'5px'}}>
                   <span style={{marginRight:'5px', fontWeight:'bold'}}>{i.qty} {i.unit}</span>
                   <button onClick={async()=>{await updateInventoryInDB({...i, qty:parseInt(i.qty)+1}); loadData()}} style={{...s.btnSec, padding:'5px 10px'}}>+</button>
                   <button onClick={async()=>{await updateInventoryInDB({...i, qty:parseInt(i.qty)-1}); loadData()}} style={{...s.btnSec, padding:'5px 10px'}}>-</button>
                   <button onClick={() => deleteInvItem(i.id)} style={s.btnDanger}>🗑️</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {view === 'detail' && activePlant && (
        <div style={s.card}>
          <button onClick={() => setView('list')} style={s.btnSec}>Kembali</button>
          <h2 style={{marginTop: '10px'}}>{activePlant.name}</h2>
          {activePlant.photo && <img src={URL.createObjectURL(activePlant.photo)} style={{width:'100%', borderRadius:'10px', marginBottom:'10px'}} />}
          <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:'10px', marginBottom:'20px'}}>
             <div style={{background: darkMode?'#333':'#f5f5f5', padding:'10px', borderRadius:'8px'}}><small>LOKASI</small><br/>{activePlant.location || '-'}</div>
             <div style={{background: darkMode?'#333':'#f5f5f5', padding:'10px', borderRadius:'8px'}}><small>EST. PANEN</small><br/>{activePlant.harvestDateEstimate || '-'}</div>
          </div>
          
          <div style={{display:'flex', gap:'10px', marginBottom:'20px'}}>
             <button onClick={()=>performAction(activePlant, 'water')} style={{...s.btn, background:colors.accentBlue, flex:1}}>Siram</button>
             <button onClick={()=>performAction(activePlant, 'fertilize')} style={{...s.btn, background:colors.accentOrange, flex:1}}>Pupuk</button>
          </div>

          {/* BAGIAN PANEN BARU */}
          <div style={{border:`1px solid ${colors.gold}`, borderRadius:'10px', padding:'15px', marginBottom:'20px', background: darkMode ? '#332b00' : '#fffde7'}}>
            <h3 style={{marginTop:0, color: darkMode ? colors.gold : '#f57f17'}}>🌾 Hasil Panen</h3>
            
            {!isHarvesting ? (
              <button onClick={() => setIsHarvesting(true)} style={{...s.btn, background: colors.gold, color:'black', width:'100%'}}>+ Catat Panen Baru</button>
            ) : (
              <div style={{display:'flex', gap:'5px', alignItems:'flex-end'}}>
                 <div style={{flex:1}}>
                    <small>Jumlah</small>
                    <input type="number" autoFocus value={harvestInput.qty} onChange={e=>setHarvestInput({...harvestInput, qty:e.target.value})} style={s.input} placeholder="0"/>
                 </div>
                 <div style={{flex:1}}>
                    <small>Satuan</small>
                    <select value={harvestInput.unit} onChange={e=>setHarvestInput({...harvestInput, unit:e.target.value})} style={s.input}>
                       <option>gram</option><option>kg</option><option>buah</option><option>ikat</option>
                    </select>
                 </div>
                 <button onClick={saveHarvest} style={{...s.btn, background:colors.primary, padding:'12px'}}>✓</button>
                 <button onClick={()=>setIsHarvesting(false)} style={{...s.btnSec, padding:'12px'}}>X</button>
              </div>
            )}

            {/* RIWAYAT PANEN */}
            {activePlant.harvests && activePlant.harvests.length > 0 && (
              <div style={{marginTop:'15px'}}>
                <small style={{fontWeight:'bold', color:colors.subText}}>RIWAYAT:</small>
                {activePlant.harvests.map((h, idx) => (
                  <div key={idx} style={{display:'flex', justifyContent:'space-between', borderBottom:`1px solid ${darkMode?'#444':'#ddd'}`, padding:'5px 0'}}>
                    <span>{h.date}</span>
                    <strong>{h.qty} {h.unit}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button onClick={async()=>{if(confirm('Hapus?')){await deletePlantFromDB(activePlant.id); setView('list');}}} style={{...s.btnSec, color:'red', marginTop:'10px', width:'100%'}}>Hapus Data</button>
        </div>
      )}

      {view === 'settings' && (
        <div style={s.card}>
          <h2 style={{marginTop:0}}>⚙️ Backup & Restore</h2>
          <div style={{display:'flex', flexDirection:'column', gap:'15px', marginTop:'20px'}}>
            <div style={{border:`1px solid ${colors.primary}`, padding:'15px', borderRadius:'10px'}}>
              <h4 style={{margin:'0 0 5px 0'}}>📤 Export JSON</h4>
              <button onClick={handleExport} style={{...s.btn, width:'100%'}}>Download Backup</button>
            </div>
            <div style={{border:`1px solid ${colors.border}`, padding:'15px', borderRadius:'10px'}}>
              <h4 style={{margin:'0 0 5px 0'}}>📥 Import JSON</h4>
              <input type="file" accept=".json" ref={fileInputRef} style={{display:'none'}} onChange={handleFileChange} />
              <button onClick={handleImportTrigger} style={{...s.btnSec, width:'100%'}}>Upload & Restore</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;