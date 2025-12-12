import { openDB } from 'idb';

const DB_NAME = 'MyGardenDB';
const STORE_PLANTS = 'plants';
const STORE_INVENTORY = 'inventory';

// --- Inisialisasi Database ---
export const initDB = async () => {
  // Kita gunakan versi 2 agar mencakup upgrade store inventory
  return openDB(DB_NAME, 2, {
    upgrade(db) {
      // Buat store tanaman jika belum ada
      if (!db.objectStoreNames.contains(STORE_PLANTS)) {
        db.createObjectStore(STORE_PLANTS, { keyPath: 'id', autoIncrement: true });
      }
      // Buat store inventaris jika belum ada
      if (!db.objectStoreNames.contains(STORE_INVENTORY)) {
        db.createObjectStore(STORE_INVENTORY, { keyPath: 'id', autoIncrement: true });
      }
    },
  });
};

// --- CRUD TANAMAN (Plants) ---
export const addPlantToDB = async (plant) => (await initDB()).add(STORE_PLANTS, plant);
export const getAllPlants = async () => (await initDB()).getAll(STORE_PLANTS);
export const updatePlantInDB = async (plant) => (await initDB()).put(STORE_PLANTS, plant);
export const deletePlantFromDB = async (id) => (await initDB()).delete(STORE_PLANTS, id);

// --- CRUD INVENTARIS (Inventory) ---
export const addInventoryToDB = async (item) => (await initDB()).add(STORE_INVENTORY, item);
export const getAllInventory = async () => (await initDB()).getAll(STORE_INVENTORY);
export const updateInventoryInDB = async (item) => (await initDB()).put(STORE_INVENTORY, item);
export const deleteInventoryFromDB = async (id) => (await initDB()).delete(STORE_INVENTORY, id);

// --- SYSTEM (Wipe Data) ---
// Fungsi ini penting untuk fitur Restore/Import Backup
export const clearAllData = async () => {
  const db = await initDB();
  const tx = db.transaction([STORE_PLANTS, STORE_INVENTORY], 'readwrite');
  await Promise.all([
    tx.objectStore(STORE_PLANTS).clear(),
    tx.objectStore(STORE_INVENTORY).clear()
  ]);
  await tx.done;
};