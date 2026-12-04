
const $ = (selector) => document.querySelector(selector);

const SUPABASE_TABLE = 'visitor_registrations';
const STORAGE_BUCKET = 'induction-documents';

const PDF_FILES = {
  Visitor: 'Visitor Safety Induction.pdf',
  Client: 'Client Safety Induction.pdf'
};

let registrationType = '';
let pdfOpened = false;
let supabaseClient = null;

const welcome = $('#welcome');
const formWrap = $('#formWrap');
const form = $('#registrationForm');
const result = $('#result');
const insuranceBox = $('#insuranceBox');
const insuranceFile = $('#insuranceFile');
const pdfAcknowledgement = $('#pdfAcknowledgement');
const message = $('#formMessage');

function showMessage(text) {
  message.textContent = text;
}

function getSupabase() {
  if (supabaseClient) return supabaseClient;

  if (!window.supabase || !SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    throw new Error('Supabase configuration is missing. Please check config.js.');
  }

  supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
  );

  return supabaseClient;
}

async function selectType(type) {
  if (!PDF_FILES[type]) return;

  registrationType = type;
  pdfOpened = false;
  pdfAcknowledgement.checked = false;

  $('#categoryTitle').textContent = `${type} Registration`;
  $('#pdfStatus').textContent =
    `Please open and read the ${type.toLowerCase()} safety induction document.`;

  welcome.classList.add('hidden');
  result.classList.add('hidden');
  formWrap.classList.remove('hidden');
  showMessage('');

  window.scrollTo({ top: 0, behavior: 'smooth' });

  try {
    const client = getSupabase();
    const { data, error } = await client.storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(PDF_FILES[type], 3600);

    if (error) throw error;

    $('#openPdf').onclick = () => {
      window.open(data.signedUrl, '_blank', 'noopener');
      pdfOpened = true;
      $('#pdfStatus').textContent =
        'Induction document opened. Please read it before acknowledging.';
    };

    $('#openPdf').disabled = false;
  } catch (error) {
    $('#pdfStatus').textContent =
      'Could not load the induction PDF. Please contact the HSE team.';
    $('#openPdf').disabled = true;
    showMessage(`PDF error: ${error.message}`);
  }
}

function goHome() {
  formWrap.classList.add('hidden');
  result.classList.add('hidden');
  welcome.classList.remove('hidden');
  form.reset();
  pdfOpened = false;
  registrationType = '';
  insuranceBox.classList.add('hidden');
  insuranceFile.required = false;
  showMessage('');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.querySelectorAll('input[name="insurance"]').forEach((radio) => {
  radio.addEventListener('change', (event) => {
    const required = event.target.value === 'yes';
    insuranceBox.classList.toggle('hidden', !required);
    insuranceFile.required = required;

    if (!required) insuranceFile.value = '';
  });
});

function makeApplicationNumber() {
  const year = new Date().getFullYear();
  const random = Math.floor(100000 + Math.random() * 900000);
  return `ITAL-${year}-${random}`;
}

async function uploadFile(client, file, folder, applicationNo) {
  if (!file) return null;

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${folder}/${applicationNo}/${Date.now()}-${safeName}`;

  const { error } = await client.storage
    .from(STORAGE_BUCKET)
    .upload(path, file, {
      cacheControl: '3600',
      upsert: false
    });

  if (error) throw error;
  return path;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  showMessage('');

  if (!form.reportValidity()) return;

  if (!registrationType) {
    showMessage('Please select Visitor or Client registration.');
    return;
  }

  if (!pdfOpened || !pdfAcknowledgement.checked) {
    showMessage('Please open the induction PDF and confirm your acknowledgement.');
    return;
  }

  const insuranceChoice =
    document.querySelector('input[name="insurance"]:checked')?.value;

  if (!insuranceChoice) {
    showMessage('Please select whether insurance is required.');
    return;
  }

  if (insuranceChoice === 'yes' && !insuranceFile.files[0]) {
    showMessage('Please upload the required insurance document.');
    return;
  }

  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  submitButton.textContent = 'Submitting...';

  try {
    const client = getSupabase();
    const applicationNo = makeApplicationNumber();

    const insurancePath = insuranceChoice === 'yes'
      ? await uploadFile(
          client,
          insuranceFile.files[0],
          'insurance',
          applicationNo
        )
      : null;

    const additionalPaths = [];

    for (const file of $('#additionalFiles').files) {
      const path = await uploadFile(
        client,
        file,
        'additional',
        applicationNo
      );
      additionalPaths.push(path);
    }

    const record = {
      'registration_type': registrationType,
      'name': $('#fullName').value.trim(),
      'emirates id': $('#eid').value.trim(),
      'mobile no': $('#mobile').value.trim(),
      'company': $('#company').value.trim(),
      'purpose': $('#purpose').value,
      'person to visit': $('#person').value.trim(),
      'visit date': $('#visitDate').value,
      'visit time': $('#visitTime').value,
      'insurance': insuranceChoice,
      'insurance file path': insurancePath,
      'additional documents': JSON.stringify(additionalPaths),
      'declaration': true,
      'status': 'Pending',
      'application no': applicationNo
    };

    const { error } = await client
      .from(SUPABASE_TABLE)
      .insert([record]);

    if (error) throw error;

    $('#applicationNo').textContent = applicationNo;
    formWrap.classList.add('hidden');
    result.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });

  } catch (error) {
    console.error(error);
    showMessage(
      `Registration could not be submitted: ${error.message}. Please contact the HSE team.`
    );
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = 'Submit Registration →';
  }
});

const today = new Date();
const localDate = new Date(
  today.getTime() - today.getTimezoneOffset() * 60000
).toISOString().slice(0, 10);

$('#visitDate').min = localDate;
$('#openPdf').disabled = true;
