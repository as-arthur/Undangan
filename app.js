/**
 * KONTRAK DATA & LOGIKA BACKEND UNDANGAN ELEKTRONIK
 * Sesuai SPEC PLAN: Tidak ada UI/desain, fokus pada validasi token dan integrasi JSONBin.
 */

// --- KONFIGURASI JSONBIN ---
const BIN_ID = "6b2eaa4d20bef432c74546e6";
// PENTING: Pastikan ini adalah Access Key (Restricted), BUKAN Master Key utama akun Anda.
const ACCESS_KEY = "$2a$10$mFapWQl3QlGyz6sBHy2rlegjwJPr9OGgomU27qGUaH95PCHYdqDO.";
const JSONBIN_URL = `https://api.jsonbin.io/v3/b/${BIN_ID}`;

// State Global
let currentGuestName = "";
let currentToken = "";
let messagesArray = [];

// --- DOM ELEMENTS ---
const elGuestName = document.getElementById("guest-name");
const elGuestStatus = document.getElementById("guest-status");
const elFormContainer = document.getElementById("message-form-container");
const elMessageInput = document.getElementById("message-input");
const elCharCount = document.getElementById("char-count");
const elBtnSend = document.getElementById("btn-send");
const elFormFeedback = document.getElementById("form-feedback");
const elMessagesList = document.getElementById("messages-list");

// --- FUNGSI BASE64URL DECODE ---
function base64UrlDecode(token) {
    try {
        // Ganti karakter URL-safe kembali ke standar Base64
        let base64 = token.replace(/-/g, "+").replace(/_/g, "/");
        
        // Tambahkan padding '=' jika diperlukan
        const pad = base64.length % 4;
        if (pad) {
            if (pad === 2) base64 += "==";
            else if (pad === 3) base64 += "=";
        }
        
        // Decode menggunakan atob dan konversi ke UTF-8
        const binaryString = atob(base64);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
        }
        return new TextDecoder("utf-8").decode(bytes);
    } catch (e) {
        return null;
    }
}

// --- VALIDASI TOKEN ---
function validateAndExtractToken() {
    const hash = window.location.hash;
    
    // Cek pola #/v/TOKEN
    const match = hash.match(/^#\/v\/([A-Za-z0-9_-]+)$/);
    if (!match) {
        showFallback("Link tidak valid (pola URL salah).");
        return false;
    }
    
    const token = match[1];
    const decodedString = base64UrlDecode(token);
    
    if (!decodedString) {
        showFallback("Link tidak valid (token tidak bisa di-decode).");
        return false;
    }
    
    // Split pada '-' pertama
    const firstDashIndex = decodedString.indexOf("-");
    if (firstDashIndex === -1) {
        showFallback("Link tidak valid (format token salah).");
        return false;
    }
    
    const no = decodedString.substring(0, firstDashIndex);
    const nama = decodedString.substring(firstDashIndex + 1).trim();
    
    // Validasi Format:
    // 1. 'no' hanya digit dan nilai > 0
    if (!/^\d+$/.test(no) || parseInt(no, 10) <= 0) {
        showFallback("Link tidak valid (nomor tidak valid).");
        return false;
    }
    
    // 2. 'nama' tidak kosong
    if (nama.length === 0) {
        showFallback("Link tidak valid (nama tamu kosong).");
        return false;
    }
    
    // 3. 'nama' tidak mengandung karakter kontrol
    // eslint-disable-next-line no-control-regex
    if (/[\x00-\x1F\x7F]/.test(nama)) {
        showFallback("Link tidak valid (nama mengandung karakter terlarang).");
        return false;
    }
    
    // Jika semua valid
    currentGuestName = nama;
    currentToken = token;
    
    elGuestName.textContent = `Halo, ${nama}!`;
    elGuestStatus.textContent = "Selamat datang di undangan kami.";
    elFormContainer.style.display = "block";
    
    return true;
}

function showFallback(message) {
    elGuestName.textContent = "Tamu Undangan";
    elGuestStatus.textContent = message;
    elFormContainer.style.display = "none";
}

// --- INTEGRASI JSONBIN ---

// Operasi Baca (GET)
async function loadMessages() {
    try {
        const response = await fetch(`${JSONBIN_URL}/latest`, {
            method: "GET",
            headers: {
                "X-Access-Key": ACCESS_KEY
            }
        });
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        // JSONBin v3 membungkus data di dalam property 'record'
        messagesArray = Array.isArray(data.record) ? data.record : [];
        renderMessages();
        
    } catch (error) {
        console.error("Gagal memuat ucapan:", error);
        // Fallback: gunakan array kosong, jangan crash
        messagesArray = [];
        renderMessages();
    }
}

// Render Daftar Ucapan ke HTML
function renderMessages() {
    elMessagesList.innerHTML = "";
    
    if (messagesArray.length === 0) {
        elMessagesList.innerHTML = "<p>Belum ada ucapan.</p>";
        return;
    }
    
    // Urutkan dari yang terbaru
    const sortedMessages = [...messagesArray].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    
    sortedMessages.forEach(msg => {
        const div = document.createElement("div");
        div.style.borderBottom = "1px solid #ccc";
        div.style.padding = "10px 0";
        
        const strong = document.createElement("strong");
        strong.textContent = msg.nama;
        
        const p = document.createElement("p");
        p.textContent = msg.pesan;
        
        const small = document.createElement("small");
        small.style.color = "#666";
        small.textContent = new Date(msg.timestamp).toLocaleString("id-ID");
        
        div.appendChild(strong);
        div.appendChild(p);
        div.appendChild(small);
        elMessagesList.appendChild(div);
    });
}

// Operasi Tulis (PUT)
async function sendMessage() {
    const pesan = elMessageInput.value.trim();
    
    // Validasi pesan
    if (pesan.length === 0) {
        elFormFeedback.textContent = "Pesan tidak boleh kosong.";
        return;
    }
    if (pesan.length > 400) {
        elFormFeedback.textContent = "Pesan maksimal 400 karakter.";
        return;
    }
    
    elFormFeedback.textContent = "Mengirim...";
    elBtnSend.disabled = true;
    
    try {
        // 1. GET array terbaru terlebih dahulu (meminimalisir race condition)
        const getResponse = await fetch(`${JSONBIN_URL}/latest`, {
            method: "GET",
            headers: { "X-Access-Key": ACCESS_KEY }
        });
        
        let latestArray = [];
        if (getResponse.ok) {
            const data = await getResponse.json();
            latestArray = Array.isArray(data.record) ? data.record : [];
        }
        
        // 2. Buat record baru
        const newRecord = {
            id: Date.now().toString(36) + Math.random().toString(36).substring(2),
            nama: currentGuestName,
            pesan: pesan,
            timestamp: new Date().toISOString(),
            token: currentToken
        };
        
        // 3. Tambahkan ke array
        latestArray.push(newRecord);
        
        // 4. PUT seluruh array ke JSONBin
        const putResponse = await fetch(JSONBIN_URL, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "X-Access-Key": ACCESS_KEY
            },
            body: JSON.stringify(latestArray)
        });
        
        if (!putResponse.ok) {
            throw new Error(`Gagal menyimpan: HTTP ${putResponse.status}`);
        }
        
        // Sukses
        messagesArray = latestArray;
        renderMessages();
        elMessageInput.value = "";
        elCharCount.textContent = "0/400";
        elFormFeedback.textContent = "Ucapan berhasil dikirim!";
        elFormFeedback.style.color = "green";
        
    } catch (error) {
        console.error("Error mengirim ucapan:", error);
        // Jangan klaim sukses, tampilkan error
        elFormFeedback.textContent = "Gagal mengirim ucapan. Silakan coba lagi.";
        elFormFeedback.style.color = "red";
    } finally {
        elBtnSend.disabled = false;
    }
}

// --- EVENT LISTENERS ---
elMessageInput.addEventListener("input", () => {
    const len = elMessageInput.value.length;
    elCharCount.textContent = `${len}/400`;
    if (len > 400) {
        elCharCount.style.color = "red";
    } else {
        elCharCount.style.color = "inherit";
    }
});

elBtnSend.addEventListener("click", sendMessage);

// Handle hash change (jika user mengubah URL secara manual)
window.addEventListener("hashchange", () => {
    if (validateAndExtractToken()) {
        loadMessages();
    }
});

// --- INISIALISASI ---
window.addEventListener("DOMContentLoaded", () => {
    if (validateAndExtractToken()) {
        loadMessages();
    }
});