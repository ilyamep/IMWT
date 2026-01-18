(async function () {

    const fileInput = document.getElementById('file');
    const uploadIcon = document.getElementById('uploadIcon');
    const uploadText = document.getElementById('uploadText');
    const fileInfo = document.getElementById('fileInfo');
    const fileName = document.getElementById('fileName');
    const fileSize = document.getElementById('fileSize');
    const removeFileBtn = document.getElementById('removeFile');
    const form = document.getElementById('uploadForm');
    const uploadArea = document.getElementById('uploadArea');
    const tabs = document.querySelectorAll('#tabs .tab');

    let uploadedFiles = [];
    let currentTab = 'Photos to PDF';


    // ენების გადამრთველის ლოგიკა
    const languageSwitcher = document.getElementById('languageSwitcher');

    if (languageSwitcher) {
        // 1. სწორი ენის მონიშვნა ჩატვირთვისას URL-ის მიხედვით
        const currentPath = window.location.pathname;

        if (currentPath.includes('/lang/es.html')) {
            languageSwitcher.value = 'es';
        } else if (currentPath.includes('/lang/de.html')) {
            languageSwitcher.value = 'de';
        } else {
            languageSwitcher.value = 'en';
        }

        // 2. ენის შეცვლის (გადამისამართების) მოვლენა
        languageSwitcher.addEventListener('change', (e) => {
            const selectedLang = e.target.value;

            if (selectedLang === 'en') {
                // თუ ინგლისურს ავირჩევთ, მივდივართ მთავარზე
                window.location.href = '/Index.html';
            } else {
                // სხვა შემთხვევაში მივდივართ /lang/es.html ან /lang/de.html
                window.location.href = `/lang/${selectedLang}.html`;
            }
        });
    }

    tabs[0].classList.remove('bg-white', 'text-gray-500');
    tabs[0].classList.add('bg-teal-50', 'text-teal-600');

    // Set current tab
    currentTab = tabs[0].textContent.trim();
    fileInput.accept = "image/png,image/jpeg";

    function formatFileSize(bytes) {
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
    }

    function updateFileUI() {
        if (!uploadedFiles.length) {
            uploadIcon.classList.remove('hidden');
            uploadText.classList.remove('hidden');
            fileInfo.classList.add('hidden');
            fileName.textContent = '';
            fileSize.textContent = '';
            return;
        }
        uploadIcon.classList.add('hidden');
        uploadText.classList.add('hidden');
        fileInfo.classList.remove('hidden');

        if (uploadedFiles.length === 1) {
            fileName.textContent = uploadedFiles[0].name;
            fileSize.textContent = formatFileSize(uploadedFiles[0].size);
        } else {
            const totalSize = uploadedFiles.reduce((sum, f) => sum + f.size, 0);
            fileName.textContent = `${uploadedFiles.length} files selected`;
            fileSize.textContent = formatFileSize(totalSize);
        }
    }

    // Tabs
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => {
                t.classList.remove('bg-teal-50', 'text-teal-600');
                t.classList.add('bg-white', 'text-gray-500');
            });
            tab.classList.remove('bg-white', 'text-gray-500');
            tab.classList.add('bg-teal-50', 'text-teal-600');

            currentTab = tab.textContent.trim();
            if (currentTab === 'Photos to PDF') {
                fileInput.accept = "image/png,image/jpeg";
                uploadText.textContent = "PNG or JPEG files only";
            } else {
                fileInput.accept = "application/pdf";
                uploadText.textContent = "PDF files only";
            }

            uploadedFiles = [];
            updateFileUI();
        });
    });

    // Drag & Drop
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(ev => {
        uploadArea.addEventListener(ev, e => {
            e.preventDefault(); e.stopPropagation();
        });
    });
    ['dragenter', 'dragover'].forEach(ev => {
        uploadArea.addEventListener(ev, () => uploadArea.classList.add('border-teal-600'));
    });
    ['dragleave', 'drop'].forEach(ev => {
        uploadArea.addEventListener(ev, () => uploadArea.classList.remove('border-teal-600'));
    });
    uploadArea.addEventListener('drop', e => {
        const files = Array.from(e.dataTransfer.files);
        if (!files.length) return;
        uploadedFiles.push(...files);
        updateFileUI();
    });

    fileInput.addEventListener('change', () => {
        const files = Array.from(fileInput.files);
        if (!files.length) return;
        uploadedFiles.push(...files);
        updateFileUI();
        fileInput.value = '';
    });

    removeFileBtn.addEventListener('click', e => {
        e.preventDefault();
        uploadedFiles = [];
        updateFileUI();
    });

    // PDF → Photos helper (step-by-step)
    async function pdfToPhotos(files) {
        const JSZipInstance = new JSZip();

        for (let f = 0; f < files.length; f++) {
            const file = files[f];
            if (file.type !== 'application/pdf') continue;

            const arrayBuffer = await file.arrayBuffer();
            const pdfDoc = await pdfjsLib.getDocument(arrayBuffer).promise;

            for (let i = 1; i <= pdfDoc.numPages; i++) {
                const page = await pdfDoc.getPage(i);
                const viewport = page.getViewport({ scale: 2 });
                const canvas = document.createElement('canvas');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                const ctx = canvas.getContext('2d');
                await page.render({ canvasContext: ctx, viewport }).promise;

                const dataUrl = canvas.toDataURL('image/jpeg', 1.0);
                const byteString = atob(dataUrl.split(',')[1]);
                const ab = new ArrayBuffer(byteString.length);
                const ia = new Uint8Array(ab);
                for (let j = 0; j < byteString.length; j++) ia[j] = byteString.charCodeAt(j);
                const blob = new Blob([ab], { type: 'image/jpeg' });

                JSZipInstance.file(`${file.name.replace('.pdf', '')}-page-${i}.jpeg`, blob);

                // UI thread დასვენება
                await new Promise(r => setTimeout(r, 50));
            }
        }

        const zipContent = await JSZipInstance.generateAsync({ type: 'blob' });
        saveAs(zipContent, 'pdf_images.zip');
    }

    // Convert
    form.addEventListener('submit', async e => {
        e.preventDefault();
        if (!uploadedFiles.length) {
            alert('Please select at least one file');
            return;
        }

        form.classList.add('hidden');
        document.getElementById('processingState').classList.remove('hidden');

        if (currentTab === 'Photos to PDF') {
            const { jsPDF } = window.jspdf;
            const pdf = new jsPDF();
            let index = 0;

            function processNext() {
                if (index >= uploadedFiles.length) {
                    document.getElementById('processingState').classList.add('hidden');
                    form.classList.remove('hidden');
                    uploadedFiles = [];
                    updateFileUI();
                    pdf.save('converted.pdf');
                    return;
                }
                const file = uploadedFiles[index];
                if (!file.type.startsWith('image/')) { index++; processNext(); return; }

                const reader = new FileReader();
                reader.onload = function (ev) {
                    const img = new Image();
                    img.onload = function () {
                        const pageWidth = pdf.internal.pageSize.getWidth();
                        const pageHeight = pdf.internal.pageSize.getHeight();
                        const ratio = Math.min(pageWidth / img.width, pageHeight / img.height);
                        const imgWidth = img.width * ratio;
                        const imgHeight = img.height * ratio;
                        const x = (pageWidth - imgWidth) / 2;
                        const y = (pageHeight - imgHeight) / 2;
                        if (index > 0) pdf.addPage();
                        pdf.addImage(img, 'JPEG', x, y, imgWidth, imgHeight);
                        index++;
                        processNext();
                    }
                    img.src = ev.target.result;
                }
                reader.readAsDataURL(file);
            }

            processNext();
        } else if (currentTab === 'PDF to Photo') {
            await pdfToPhotos(uploadedFiles);
            document.getElementById('processingState').classList.add('hidden');
            form.classList.remove('hidden');
            uploadedFiles = [];
            updateFileUI();
        }
    });

})();
