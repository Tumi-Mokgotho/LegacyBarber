// ===== FIREBASE CONFIGURATION =====
// YOUR FIREBASE CONFIG - COPY THIS EXACTLY
const firebaseConfig = {
  apiKey: "AIzaSyBHFHXXAxWxJjMgWxd9DEWMRobMiCwItLE",
  authDomain: "legacy-barber.firebaseapp.com",
  projectId: "legacy-barber",
  storageBucket: "legacy-barber.firebasestorage.app",
  messagingSenderId: "471513985940",
  appId: "1:471513985940:web:6ab708c9d4b248eca91581",
  measurementId: "G-H2GX31ZQQD"
};

// Initialize Firebase
try {
  firebase.initializeApp(firebaseConfig);
  console.log('Firebase initialized successfully!');
} catch (error) {
  console.error('Firebase initialization error:', error);
}

// Initialize Firestore with settings
const db = firebase.firestore();

// Enable offline persistence (optional but recommended)
db.enablePersistence()
  .then(() => {
    console.log('Firestore persistence enabled');
  })
  .catch((err) => {
    console.warn('Firestore persistence error:', err);
  });

// ===== DATA =====
const TIMES = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00"];

// Shop WhatsApp number (REPLACE WITH YOUR ACTUAL NUMBER)
const SHOP_WHATSAPP = "27796499879";

// State
let currentStep = 'form';
let selectedTime = null;
let bookedTimes = []; // Array to store booked time slots
let formData = {
  name: '',
  phone: '',
  date: new Date().toISOString().slice(0, 10),
  service: 'Fade'
};

// DOM elements
const modal = document.getElementById('bookingModal');
const modalBody = document.getElementById('modalBody');

// ===== HAMBURGER MENU =====
const hamburger = document.getElementById('hamburgerBtn');
const mobileNav = document.getElementById('mobileNav');
const mobileOverlay = document.getElementById('mobileOverlay');

function toggleMobileMenu() {
  hamburger.classList.toggle('active');
  mobileNav.classList.toggle('open');
  mobileOverlay.classList.toggle('active');
  document.body.classList.toggle('no-scroll');
}

function closeMobileMenu() {
  hamburger.classList.remove('active');
  mobileNav.classList.remove('open');
  mobileOverlay.classList.remove('active');
  document.body.classList.remove('no-scroll');
}

hamburger?.addEventListener('click', toggleMobileMenu);
mobileOverlay?.addEventListener('click', closeMobileMenu);
document.querySelectorAll('[data-close]').forEach(el => {
  el.addEventListener('click', closeMobileMenu);
});

// ===== FIREBASE FUNCTIONS =====

// Check if Firestore is ready
function isFirestoreReady() {
  try {
    const test = db.collection('test').doc('test');
    return true;
  } catch (error) {
    console.error('Firestore not ready:', error);
    return false;
  }
}

// Get booked times for a specific date
async function getBookedTimes(date) {
  try {
    console.log('Fetching booked times for:', date);
    const snapshot = await db.collection('bookings')
      .where('date', '==', date)
      .where('status', '==', 'confirmed')
      .get();

    const booked = [];
    snapshot.forEach(doc => {
      const data = doc.data();
      booked.push(data.time);
    });
    
    console.log('Booked times:', booked);
    return booked;
  } catch (error) {
    console.error('Error fetching booked times:', error);
    return [];
  }
}

// Save booking to Firebase
async function saveBookingToFirebase(bookingData) {
  try {
    console.log('Attempting to save booking:', bookingData);
    
    if (!isFirestoreReady()) {
      throw new Error('Firestore is not ready. Please check your Firebase configuration.');
    }

    const docRef = await db.collection('bookings').add({
      name: bookingData.name,
      phone: bookingData.phone,
      service: bookingData.service,
      date: bookingData.date,
      time: bookingData.time,
      status: 'confirmed',
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    
    console.log('✅ Booking saved successfully! ID:', docRef.id);
    return docRef.id;
    
  } catch (error) {
    console.error('❌ Error saving booking:', error);
    throw error;
  }
}

// Load today's bookings from Firebase
async function loadTodayBookings() {
  const bookingsList = document.getElementById('bookingsList');
  if (!bookingsList) return;

  try {
    console.log('Loading today\'s bookings...');
    const today = new Date().toISOString().slice(0, 10);
    
    const snapshot = await db.collection('bookings')
      .where('date', '==', today)
      .orderBy('time')
      .get();

    console.log('Bookings found:', snapshot.size);

    if (snapshot.empty) {
      bookingsList.innerHTML = `
        <div class="empty-state">
          <p style="color: var(--text-muted); text-align: center; padding: 2rem;">
            No bookings for today. 📅
          </p>
        </div>
      `;
      return;
    }

    let html = '';
    snapshot.forEach(doc => {
      const data = doc.data();
      html += `
        <div class="booking-item">
          <div class="booking-time">${data.time}</div>
          <div class="booking-info">
            <div class="booking-name">${data.name}</div>
            <div class="booking-service">${data.service}</div>
          </div>
          <div class="booking-phone">
            <a href="tel:${data.phone}">${data.phone}</a>
          </div>
          <button class="booking-status ${data.status}" data-id="${doc.id}">${data.status}</button>
        </div>
      `;
    });

    bookingsList.innerHTML = html;

    // Add status toggle functionality
    document.querySelectorAll('.booking-status').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        const currentStatus = btn.textContent;
        const newStatus = currentStatus === 'confirmed' ? 'completed' : 'confirmed';
        
        try {
          await db.collection('bookings').doc(id).update({
            status: newStatus
          });
          btn.textContent = newStatus;
          btn.className = `booking-status ${newStatus}`;
          console.log('Status updated to:', newStatus);
        } catch (error) {
          console.error('Error updating status:', error);
          alert('Error updating status. Please try again.');
        }
      });
    });

  } catch (error) {
    console.error('Error loading bookings:', error);
    bookingsList.innerHTML = `
      <p style="color: var(--text-muted); text-align: center; padding: 2rem;">
        ⚠️ Error loading bookings. Please check your Firebase configuration.
        <br><small style="color: var(--text-muted);">${error.message}</small>
      </p>
    `;
  }
}

// ===== WHATSAPP FUNCTIONS =====

function sendWhatsAppConfirmation(bookingDetails) {
  const { name, phone, service, date, time } = bookingDetails;
  const formattedDate = new Date(date).toDateString();

  const message = `*LEGACY BARBER*

*BOOKING CONFIRMATION*

*Name:* ${name}
*Phone:* ${phone}
*Service:* ${service}
*Date:* ${formattedDate}
*Time:* ${time}

Thank you for choosing Legacy Barber!
Please arrive 5 minutes before your appointment.

142 Mercer St, Studio 4 · Polokwane
For changes: Reply to this message

*See you soon!*`;

  const encodedMessage = encodeURIComponent(message);
  const whatsappUrl = `https://wa.me/${SHOP_WHATSAPP}?text=${encodedMessage}`;
  window.open(whatsappUrl, '_blank');
}

function sendCustomerWhatsApp(bookingDetails) {
  const { name, service, date, time, customerPhone } = bookingDetails;
  const formattedDate = new Date(date).toDateString();

  let cleanPhone = customerPhone.replace(/\D/g, '');
  if (cleanPhone.startsWith('0')) {
    cleanPhone = '27' + cleanPhone.substring(1);
  }
  if (!cleanPhone.startsWith('27') && !cleanPhone.startsWith('+27')) {
    cleanPhone = '27' + cleanPhone;
  }

  const message = `*Legacy Barber*

Your booking is confirmed!

*Service:* ${service}
*Date:* ${formattedDate}
*Time:* ${time}

142 Mercer St, Studio 4 · Polokwane

Thank you for choosing us! `;

  const encodedMessage = encodeURIComponent(message);
  const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodedMessage}`;
  window.open(whatsappUrl, '_blank');
}

// ===== BOOKING MODAL =====

function attachServiceButtons() {
  document.querySelectorAll('.book-link').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const serviceName = btn.getAttribute('data-service');
      openModal(serviceName);
    });
  });
}

function openModal(serviceVal) {
  if (serviceVal) formData.service = serviceVal;
  currentStep = 'form';
  selectedTime = null;
  renderFormStep();
  modal.classList.add('active');
  document.body.style.overflow = 'hidden';
  closeMobileMenu();
}

function closeModal() {
  modal.classList.remove('active');
  document.body.style.overflow = '';
}

async function renderFormStep() {
  const SERVICES_LIST = [
    "Fade", "Low Fade", "High Fade", "Buzz Cut",
    "Afro", "Dreadlocks", "Braids", "Mohawk", "Taper"
  ];

  // Get selected date or use today
  const selectedDate = formData.date || new Date().toISOString().slice(0, 10);
  
  // Fetch booked times for the selected date
  bookedTimes = await getBookedTimes(selectedDate);

  modalBody.innerHTML = `
    <form id="bookingForm">
      <div class="form-group">
        <label>Choose a Style</label>
        <select id="modalService">
          ${SERVICES_LIST.map(s => `<option ${formData.service === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
      </div>
      <div class="flex-row-2">
        <div class="form-group">
          <label>Full name</label>
          <input id="modalName" type="text" value="${formData.name}" placeholder="James Carter" required>
        </div>
        <div class="form-group">
          <label>WhatsApp Number</label>
          <input id="modalPhone" type="tel" value="${formData.phone}" placeholder="(+27) 123 4567" required>
          <small style="font-size:0.6rem; color:var(--text-muted); display:block; margin-top:0.2rem;">We'll send confirmation here</small>
        </div>
      </div>
      <div class="form-group">
        <label>Date</label>
        <input id="modalDate" type="date" value="${formData.date}" min="${new Date().toISOString().slice(0, 10)}" required>
      </div>
      <div class="form-group">
        <label>Pick a time</label>
        <div id="timeSlots" class="time-grid"></div>
        <small style="font-size:0.6rem; color:var(--text-muted); display:block; margin-top:0.3rem;">
          ⚡ Grayed out times are already booked
        </small>
      </div>
      <button type="submit" class="btn-primary btn-full" id="confirmBtn">Confirm Booking →</button>
    </form>
  `;

  // Render time slots
  const timeContainer = document.getElementById('timeSlots');
  TIMES.forEach(t => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isBooked = bookedTimes.includes(t);
    const isSelected = selectedTime === t;
    
    btn.className = `time-slot ${isSelected ? 'selected' : ''} ${isBooked ? 'booked' : ''}`;
    btn.textContent = t;
    btn.disabled = isBooked;
    
    if (!isBooked) {
      btn.onclick = () => {
        selectedTime = t;
        renderFormStep();
      };
    }
    
    timeContainer.appendChild(btn);
  });

  // Add date change listener to refresh booked times
  const dateInput = document.getElementById('modalDate');
  dateInput.addEventListener('change', async (e) => {
    const newDate = e.target.value;
    formData.date = newDate;
    selectedTime = null;
    bookedTimes = await getBookedTimes(newDate);
    renderFormStep();
  });

  const formEl = document.getElementById('bookingForm');
  formEl.onsubmit = async (e) => {
    e.preventDefault();
    
    const confirmBtn = document.getElementById('confirmBtn');
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Saving...';

    const nameInput = document.getElementById('modalName').value.trim();
    const phoneInput = document.getElementById('modalPhone').value.trim();
    const dateInput = document.getElementById('modalDate').value;
    const serviceSelect = document.getElementById('modalService').value;

    if (!nameInput || !phoneInput || !selectedTime) {
      alert('Please fill all fields and select a time.');
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'Confirm Booking →';
      return;
    }

    // Check if the selected time is still available
    const currentBookedTimes = await getBookedTimes(dateInput);
    if (currentBookedTimes.includes(selectedTime)) {
      alert('Sorry, this time slot has just been booked. Please select another time.');
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'Confirm Booking →';
      bookedTimes = currentBookedTimes;
      renderFormStep();
      return;
    }

    formData = {
      name: nameInput,
      phone: phoneInput,
      date: dateInput,
      service: serviceSelect
    };

    try {
      console.log('Saving booking to Firebase...');
      
      const docId = await saveBookingToFirebase({
        name: formData.name,
        phone: formData.phone,
        service: formData.service,
        date: formData.date,
        time: selectedTime
      });

      console.log('✅ Booking saved! ID:', docId);

      sendWhatsAppConfirmation({
        name: formData.name,
        phone: formData.phone,
        service: formData.service,
        date: formData.date,
        time: selectedTime
      });

      setTimeout(() => {
        sendCustomerWhatsApp({
          name: formData.name,
          service: formData.service,
          date: formData.date,
          time: selectedTime,
          customerPhone: formData.phone
        });
      }, 500);

      currentStep = 'done';
      renderDoneStep();
      
      setTimeout(() => {
        loadTodayBookings();
      }, 1000);

    } catch (error) {
      console.error('❌ Error:', error);
      alert('❌ Error saving booking: ' + error.message + '\n\nPlease check your Firebase configuration and make sure Firestore is enabled in test mode.');
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'Confirm Booking →';
    }
  };
}

function renderDoneStep() {
  modalBody.innerHTML = `
    <div class="success-state">
      <i data-lucide="check-circle-2" class="check-icon"></i>
      <h3 class="modal-title" style="font-size:1.8rem">Booking Confirmed! ✅</h3>
      <p style="margin:1rem 0; color: var(--text-light);">
        <strong>${formData.service}</strong><br>
        ${new Date(formData.date).toDateString()} at <strong>${selectedTime}</strong>
      </p>
      <p style="font-size:0.85rem; color:var(--text-muted);">
        A WhatsApp confirmation has been sent to:<br>
        <strong>${formData.phone}</strong>
      </p>
      <p style="font-size:0.75rem; color:var(--legacy-blue); margin-top:0.8rem;">
        Please check your WhatsApp messages
      </p>
      <button id="doneBtn" class="btn-primary btn-full" style="margin-top:1rem">Done</button>
    </div>
  `;
  lucide.createIcons();
  document.getElementById('doneBtn')?.addEventListener('click', closeModal);
}

// ===== EVENT LISTENERS =====
document.getElementById('globalBookBtn')?.addEventListener('click', () => openModal(null));
document.getElementById('mobileBookBtn')?.addEventListener('click', () => openModal(null));
document.getElementById('heroBookBtn')?.addEventListener('click', () => openModal(null));
document.getElementById('visitBookBtn')?.addEventListener('click', () => openModal(null));
document.getElementById('closeModalBtn')?.addEventListener('click', closeModal);
modal?.addEventListener('click', (e) => {
  if (e.target === modal) closeModal();
});

// ===== INITIALIZE =====
console.log('🚀 Initializing Legacy Barber...');
attachServiceButtons();
loadTodayBookings();
lucide.createIcons();

// Test Firebase connection
(async function testFirebase() {
  try {
    console.log('🔍 Testing Firebase connection...');
    const testDoc = await db.collection('test').doc('connection-test').set({
      timestamp: firebase.firestore.FieldValue.serverTimestamp(),
      message: 'Connection successful!'
    });
    console.log('✅ Firebase connection successful!');
  } catch (error) {
    console.error('❌ Firebase connection failed:', error);
    console.log('⚠️ Please check:');
    console.log('1. Your Firebase config is correct');
    console.log('2. Firestore is enabled in your Firebase Console');
    console.log('3. Firestore is in "test mode" for development');
  }
})();
