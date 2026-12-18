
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

// DIGITAL SIGNATURE SETUP
const signatureCanvas = $('#signatureCanvas');
const signatureStatus = $('#signatureStatus');
const clearSignatureButton = $('#clearSignature');
const signatureFile = $('#signatureFile');
const signaturePreview = $('#signaturePreview');
const removeSignatureUploadButton = $('#removeSignatureUpload');
const signatureContext = signatureCanvas.getContext('2d');

let hasSignature = false;
let hasDrawnSignature = false;
let isDrawing = false;
let uploadedSignatureFile = null;
let signaturePreviewUrl = null;

signatureContext.strokeStyle = '#111827';
signatureContext.fillStyle = '#111827';
signatureContext.lineWidth = 3;
signatureContext.lineCap = 'round';
signatureContext.lineJoin = 'round';

function getSignaturePosition(event) {
  const rect = signatureCanvas.getBoundingClientRect();

  return {
    x: (event.clientX - rect.left) *
      (signatureCanvas.width / rect.width),
    y: (event.clientY - rect.top) *
      (signatureCanvas.height / rect.height)
  };
}

function clearUploadedSignature() {
  uploadedSignatureFile = null;
  signatureFile.value = '';
  signaturePreview.hidden = true;
  signaturePreview.removeAttribute('src');

  if (signaturePreviewUrl) {
    URL.revokeObjectURL(signaturePreviewUrl);
    signaturePreviewUrl = null;
  }
}

function clearDrawnSignature() {
  signatureContext.clearRect(
    0, 0, signatureCanvas.width, signatureCanvas.height
  );
  hasDrawnSignature = false;
}

function resetSignature() {
  clearUploadedSignature();
  clearDrawnSignature();
  hasSignature = false;
  isDrawing = false;
  signatureStatus.textContent = 'Please draw or upload your signature.';
}

signatureCanvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();

  clearUploadedSignature();

  isDrawing = true;
  hasDrawnSignature = true;
  hasSignature = true;

  signatureCanvas.setPointerCapture(event.pointerId);

  const position = getSignaturePosition(event);

  signatureContext.beginPath();
  signatureContext.arc(position.x, position.y, 1.5, 0, Math.PI * 2);
  signatureContext.fill();

  signatureContext.beginPath();
  signatureContext.moveTo(position.x, position.y);

  signatureStatus.textContent = 'Drawn signature captured.';
});

signatureCanvas.addEventListener('pointermove', (event) => {
  if (!isDrawing) return;

  event.preventDefault();

  const position = getSignaturePosition(event);
  signatureContext.lineTo(position.x, position.y);
  signatureContext.stroke();
});

function stopSignatureDrawing() {
  isDrawing = false;
}

signatureCanvas.addEventListener('pointerup', stopSignatureDrawing);
signatureCanvas.addEventListener('pointercancel', stopSignatureDrawing);

clearSignatureButton.addEventListener('click', () => {
  clearDrawnSignature();

  hasSignature = Boolean(uploadedSignatureFile);

  signatureStatus.textContent = hasSignature
    ? 'Uploaded signature is ready.'
    : 'Please draw or upload your signature.';
});

signatureFile.addEventListener('change', () => {
  const file = signatureFile.files[0];
  if (!file) return;

  const allowedTypes = ['image/png', 'image/jpeg'];

  if (!allowedTypes.includes(file.type)) {
    clearUploadedSignature();
    hasSignature = hasDrawnSignature;
    signatureStatus.textContent = 'Please upload a PNG or JPG image.';
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    clearUploadedSignature();
    hasSignature = hasDrawnSignature;
    signatureStatus.textContent = 'Signature image must be 5 MB or smaller.';
    return;
  }

  clearUploadedSignature();
  clearDrawnSignature();

  uploadedSignatureFile = file;
  signaturePreviewUrl = URL.createObjectURL(file);
  signaturePreview.src = signaturePreviewUrl;
  signaturePreview.hidden = false;

  hasSignature = true;
  signatureStatus.textContent = 'Uploaded signature captured.';
});

removeSignatureUploadButton.addEventListener('click', () => {
  clearUploadedSignature();

  hasSignature = hasDrawnSignature;

  signatureStatus.textContent = hasSignature
    ? 'Drawn signature is ready.'
    : 'Please draw or upload your signature.';
});
async function getSignatureFile() {
  if (uploadedSignatureFile) return uploadedSignatureFile;

  if (!hasDrawnSignature) {
    throw new Error('Please provide your digital signature.');
  }

  const signatureBlob = await new Promise((resolve, reject) => {
    signatureCanvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not capture signature.'));
    }, 'image/png');
  });

  return new File([signatureBlob], 'signature.png', {
    type: 'image/png'
  });
}
function showMessage(text) {
  message.textContent = text;
}

function getSupabase() {
  if (supabaseClient) return supabaseClient;

  if (!window.supabase || !SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    throw new Error(
      'Supabase configuration is missing. Please check config.js.'
    );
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

  resetSignature();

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
  resetSignature();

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

async function getSignatureFile() {
  if (uploadedSignatureFile) {
    return uploadedSignatureFile;
  }

  if (!hasDrawnSignature) {
    throw new Error('Please provide your digital signature.');
  }

  const signatureBlob = await new Promise((resolve, reject) => {
    signatureCanvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Could not capture signature.'));
      }
    }, 'image/png');
  });

  return new File(
    [signatureBlob],
    'signature.png',
    { type: 'image/png' }
  );
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  showMessage('');

  if (!form.reportValidity()) return;

  if (!registrationType) {
    showMessage('Please select Visitor or Client registration.');
    return;
  }

  if (!hasSignature) {
    showMessage('Please provide your digital signature before submission.');
    signatureStatus.textContent = 'Signature is required.';
    return;
  }

  if (!pdfOpened || !pdfAcknowledgement.checked) {
    showMessage(
      'Please open the induction PDF and confirm your acknowledgement.'
    );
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

    // SAVE DIGITAL SIGNATURE
    const signatureFileToUpload = await getSignatureFile();

    const signaturePath = await uploadFile(
      client,
      signatureFileToUpload,
      'signatures',
      applicationNo
    );

    const record = {
      registration_type: registrationType,
      visitor_type: registrationType,
      full_name: $('#fullName').value.trim(),
      emirates_id: $('#eid').value.trim(),
      mobile: $('#mobile').value.trim(),
      company: $('#company').value.trim(),
      purpose: $('#purpose').value,
      person_to_visit: $('#person').value.trim(),
      visit_date: $('#visitDate').value,
      visit_time: $('#visitTime').value,
      insurance: insuranceChoice,
      insurance_file_path: insurancePath,
      additional_documents: additionalPaths,
      signature_path: signaturePath,
      signature_signed_at: new Date().toISOString(),
      induction_acknowledged: true,
      declaration: true,
      status: 'Pending',
      application_no: applicationNo
    };

    const { error } = await client
      .from(SUPABASE_TABLE)
      .insert([record]);

    if (error) throw error;

    const { error: emailError } = await client.functions.invoke(
      'swift-action',
      {
        body: {
          application_no: applicationNo,
          full_name: record.full_name,
          visitor_type: record.visitor_type,
          company: record.company,
          mobile: record.mobile,
          person_to_visit: record.person_to_visit,
          visit_date: record.visit_date,
          visit_time: record.visit_time,
          purpose: record.purpose,
          status: record.status
        }
      }
    );

    if (emailError) {
      console.error('Email notification failed:', emailError);
    }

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
