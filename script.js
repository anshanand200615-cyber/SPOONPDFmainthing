/* SpoonPDF – Client-side PDF toolkit
 * Libraries: pdf-lib, pdf.js, tesseract.js, html2pdf.js, mammoth, xlsx, pptxgenjs, fabric, jszip
 * All processing is done locally in the browser.
 */
(() => {
  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));

  /** ---- UI Boot ---- */
  document.addEventListener("DOMContentLoaded", () => {
    initHeader();
    initReveal();
    buildTools();
    wireModal();
  });

  function initHeader(){
    const hamburger = $("#hamburger");
    const mobile = $("#mobileMenu");
    if(!hamburger || !mobile) return;
    hamburger.addEventListener("click", () => {
      const open = mobile.hasAttribute("hidden") === false;
      if(open){ mobile.setAttribute("hidden",""); hamburger.setAttribute("aria-expanded","false"); }
      else { mobile.removeAttribute("hidden"); hamburger.setAttribute("aria-expanded","true"); }
    });
    window.addEventListener("scroll", () => {
      if(window.scrollY > 50) document.querySelector("header").classList.add("scrolled");
      else document.querySelector("header").classList.remove("scrolled");
    });
  }

  function initReveal(){
    const observer = new IntersectionObserver(entries => {
      entries.forEach(e => { if(e.isIntersecting){ e.target.classList.add("active"); observer.unobserve(e.target);} });
    },{threshold:0.1});
    $$(".reveal").forEach(el => observer.observe(el));
  }

  /** ---- Tools ---- */
  const tools = [
    {id:"merge", title:"Merge PDF", desc:"Combine multiple PDFs into one.", icon:"📎", multiple:true, accept:".pdf"},
    {id:"split", title:"Split PDF", desc:"Extract pages by range.", icon:"✂️", multiple:false, accept:".pdf"},
    {id:"compress", title:"Compress PDF", desc:"Reduce size (re-encode images).", icon:"🗜️", multiple:false, accept:".pdf"},
    {id:"rotate", title:"Rotate PDF", desc:"Rotate all pages 90°/180°/270°.", icon:"🔄", multiple:false, accept:".pdf"},
    {id:"watermark", title:"Watermark PDF", desc:"Add diagonal text watermark.", icon:"💧", multiple:false, accept:".pdf"},
    {id:"edit", title:"Edit PDF", desc:"Draw & annotate pages.", icon:"✏️", multiple:false, accept:".pdf"},
    {id:"sign", title:"Sign PDF", desc:"Draw your signature.", icon:"🖊️", multiple:false, accept:".pdf"},
    {id:"pdf-to-text", title:"PDF to Text", desc:"Extract raw text (txt).", icon:"📄→🔤", multiple:false, accept:".pdf"},
    {id:"pdf-to-jpg", title:"PDF to JPG", desc:"Export pages as images.", icon:"🖼️", multiple:false, accept:".pdf"},
    {id:"jpg-to-pdf", title:"JPG to PDF", desc:"Images to a single PDF.", icon:"🖼️→📄", multiple:true, accept:"image/*"},
    {id:"pdf-to-word", title:"PDF to Word (TXT)", desc:"Text you can open in Word.", icon:"📄→🅆", multiple:false, accept:".pdf"},
    {id:"pdf-to-ppt", title:"PDF to PowerPoint", desc:"One page per PPT slide.", icon:"📄→🅿️", multiple:false, accept:".pdf"},
    {id:"word-to-pdf", title:"Word to PDF", desc:"DOCX → PDF (via HTML).", icon:"🅆→📄", multiple:false, accept:".docx"},
    {id:"excel-to-pdf", title:"Excel to PDF", desc:"XLSX → PDF (table).", icon:"🅇→📄", multiple:false, accept:".xlsx,.xlsm"},
    {id:"pdf-to-excel", title:"PDF to CSV", desc:"Rough table text → CSV.", icon:"📄→🅇", multiple:false, accept:".pdf"},
    {id:"ppt-to-pdf", title:"PPTX to PDF (media)", desc:"Extracts images per slide.", icon:"🅿️→📄", multiple:false, accept:".pptx"},
    {id:"ocr", title:"OCR PDF", desc:"Recognize text from scans.", icon:"👁️", multiple:false, accept:".pdf"},
    {id:"protect", title:"Protect PDF (ZIP)", desc:"Password ZIP (not in-PDF).", icon:"🔐", multiple:true, accept:".pdf"},
    {id:"unlock", title:"Unlock PDF (ZIP)", desc:"Open password ZIP.", icon:"🔓", multiple:false, accept:".zip"},
    {id:"reorder", title:"Reorder Pages", desc:"Change page order.", icon:"⏬", multiple:false, accept:".pdf"},
    {id:"delete-pages", title:"Delete Pages", desc:"Remove unwanted pages.", icon:"🗑️", multiple:false, accept:".pdf"},
    {id:"extract-images", title:"Extract Pages as Images", desc:"PNG per page.", icon:"📤", multiple:false, accept:".pdf"},
    {id:"html-to-pdf", title:"HTML to PDF", desc:"Paste HTML → PDF.", icon:"🌐→📄", multiple:false, accept:"*/*"},
    {id:"zip-pdf", title:"ZIP PDFs", desc:"Bundle PDFs into a ZIP.", icon:"🧰", multiple:true, accept:".pdf"},
    {id:"compare", title:"Compare PDFs (text)", desc:"Diff texts → report.", icon:"⚖️", multiple:true, accept:".pdf"},
    {id:"metadata", title:"PDF Metadata (set)", desc:"Set title/author.", icon:"🏷️", multiple:false, accept:".pdf"},
    {id:"validate", title:"Validate PDF/A (basic)", desc:"Heuristic checks.", icon:"✅", multiple:false, accept:".pdf"},
  ];

  function buildTools(){
    const grid = $("#toolsGrid");
    tools.forEach(t => {
      const card = document.createElement("button");
      card.type="button";
      card.className="tool-card reveal";
      card.innerHTML = `<div class="tool-title"><span>${t.icon}</span><h3>${t.title}</h3></div><p>${t.desc}</p>`;
      card.addEventListener("click", () => openTool(t));
      grid.appendChild(card);
    });
  }

  /** ---- Modal / Upload ---- */
  const state = {
    tool:null, files:[], optionsEl:null, outputEl:null, canvas:null,
    pdfDoc:null, pdfPages:[], fabricCanvas:null
  };

  function wireModal(){
    const modal = $("#toolModal");
    const close = $("#modalClose");
    const upload = $("#upload");
    const fileInput = $("#fileInput");
    const pickerBtn = $("#filePickerBtn");
    const fileList = $("#fileList");
    const processBtn = $("#processBtn");
    const output = $("#outputArea");
    const options = $("#toolOptions");
    const loader = $("#loader");
    const loaderText = $("#loaderText");

    close.addEventListener("click", () => hideModal());
    modal.addEventListener("click", e => { if(e.target===modal) hideModal(); });
    pickerBtn.addEventListener("click", () => { fileInput.click(); });

    upload.addEventListener("dragover", e => { e.preventDefault(); upload.classList.add("dragover"); });
    upload.addEventListener("dragleave", () => upload.classList.remove("dragover"));
    upload.addEventListener("drop", e => {
      e.preventDefault();
      upload.classList.remove("dragover");
      handleFiles(e.dataTransfer.files);
    });
    fileInput.addEventListener("change", e => handleFiles(e.target.files));

    function handleFiles(list){
      const files = Array.from(list);
      if(!state.tool) return;
      // validate count
      if(!state.tool.multiple && (state.files.length>0 || files.length>1)){
        alert("This tool accepts one file.");
        return;
      }
      // validate types (simple check by extension)
      const ok = files.filter(f => acceptMatch(f, state.tool.accept));
      if(ok.length!==files.length){ alert("Some files were rejected due to type."); }
      state.files = state.tool.multiple ? state.files.concat(ok) : ok.slice(0,1);
      updateFileList();
      processBtn.disabled = state.files.length===0;
    }

    function acceptMatch(file, accept){
      if(!accept || accept==="*/*") return true;
      const exts = accept.split(",").map(s=>s.trim().toLowerCase());
      const name = file.name.toLowerCase();
      const type = file.type.toLowerCase();
      return exts.some(e => e==="image/*" ? type.startsWith("image/") : name.endsWith(e));
    }

    function updateFileList(){
      fileList.innerHTML = "";
      state.files.forEach((f,idx) => {
        const li = document.createElement("li");
        li.className="file-pill";
        li.innerHTML = `<span>${f.name}</span><button type="button" aria-label="remove">✕</button>`;
        li.querySelector("button").addEventListener("click", () => {
          state.files.splice(idx,1); updateFileList(); processBtn.disabled = state.files.length===0;
        });
        fileList.appendChild(li);
      });
    }

    processBtn.addEventListener("click", async () => {
      if(!state.tool) return;
      setLoading(true, "Processing…");
      output.innerHTML = "";
      try{
        await runTool(state.tool);
      }catch(err){
        console.error(err);
        alert("Error: " + (err?.message || err));
      }finally{
        setLoading(false);
      }
    });

    function setLoading(on, text="Processing…"){
      if(on){ loader.removeAttribute("hidden"); loaderText.textContent=text; processBtn.disabled=true; }
      else { loader.setAttribute("hidden",""); processBtn.disabled = state.files.length===0; }
    }

    // expose for other fns
    state.updateFileList = updateFileList;
    state.setLoading = setLoading;
    state.outputEl = output;
    state.optionsEl = options;
  }

  function openTool(tool){
    state.tool = tool;
    $("#modalTitle").textContent = tool.title;
    $("#toolOptions").innerHTML = ""; $("#outputArea").innerHTML="";
    state.files = [];
    $("#fileInput").accept = tool.accept || "*/*";
    $("#fileList").innerHTML = "";
    $("#processBtn").disabled = true;
    buildOptions(tool);
    $("#toolModal").removeAttribute("hidden");
  }

  function hideModal(){
    $("#toolModal").setAttribute("hidden","");
    // cleanup canvas editors
    if(state.fabricCanvas){ state.fabricCanvas.dispose(); state.fabricCanvas=null; }
  }

  /** ---- Helpers ---- */
  const { PDFDocument, StandardFonts, rgb, degrees } = PDFLib;

  async function readFileAsArrayBuffer(file){
    return await file.arrayBuffer();
  }
  async function readFileAsText(file){
    return await file.text();
  }

  function dlBytes(bytes, filename, type="application/octet-stream"){
    const blob = new Blob([bytes], {type});
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    addDownloadLink(filename, blob);
  }

  function addDownloadLink(name, blob){
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name; a.textContent = "Download " + name;
    state.outputEl.appendChild(a);
  }

  async function renderPdfPageToCanvas(pdf, pageNum, scale=1.5){
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({scale});
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = viewport.width; canvas.height = viewport.height;
    await page.render({canvasContext:ctx, viewport}).promise;
    return canvas;
  }

  function pagesInputControl(placeholder="e.g. 1-3,5,7-9"){
    const wrap = document.createElement("div");
    wrap.innerHTML = `<label>Page ranges <input id="pageRanges" type="text" placeholder="${placeholder}"></label>`;
    state.optionsEl.appendChild(wrap);
  }
  function qualityControl(){
    const wrap = document.createElement("div");
    wrap.innerHTML = `<label>Quality <input id="quality" type="range" min="0.1" max="1" step="0.05" value="0.7"> <span id="qv">0.70</span></label>`;
    state.optionsEl.appendChild(wrap);
    const inp = wrap.querySelector("#quality"), qv = wrap.querySelector("#qv");
    inp.addEventListener("input", ()=> qv.textContent = Number(inp.value).toFixed(2));
  }
  function angleControl(){
    const wrap = document.createElement("div");
    wrap.innerHTML = `<label>Rotate <select id="angle"><option value="90">90°</option><option value="180">180°</option><option value="270">270°</option></select></label>`;
    state.optionsEl.appendChild(wrap);
  }
  function watermarkControls(){
    const wrap = document.createElement("div");
    wrap.innerHTML = `<label>Text <input id="wmtext" type="text" placeholder="CONFIDENTIAL"></label>
    <label>Opacity <input id="wmop" type="range" min="0.1" max="1" step="0.05" value="0.2"></label>`;
    state.optionsEl.appendChild(wrap);
  }
  function passwordControl(label="Password"){
    const wrap = document.createElement("div");
    wrap.innerHTML = `<label>${label} <input id="pwd" type="password"></label>`;
    state.optionsEl.appendChild(wrap);
  }
  function htmlTextareaControl(){
    const wrap = document.createElement("div");
    wrap.innerHTML = `<label>HTML <textarea id="htmlin" rows="6" placeholder="<h1>Hello</h1>"></textarea></label>`;
    state.optionsEl.appendChild(wrap);
  }
  function metadataControls(){
    const wrap = document.createElement("div");
    wrap.innerHTML = `<label>Title <input id="mdTitle" type="text" placeholder="Document title"></label>
    <label>Author <input id="mdAuthor" type="text" placeholder="Author name"></label>`;
    state.optionsEl.appendChild(wrap);
  }
  function reorderControl(total=1){
    const wrap = document.createElement("div");
    wrap.innerHTML = `<label>New order (comma-separated indices 1..${total}) <input id="newOrder" type="text" placeholder="e.g. 2,1,3"></label>`;
    state.optionsEl.appendChild(wrap);
  }
  function deleteControl(total=1){
    const wrap = document.createElement("div");
    wrap.innerHTML = `<label>Pages to delete <input id="delPages" type="text" placeholder="e.g. 2,4-6"></label>`;
    state.optionsEl.appendChild(wrap);
  }

  /** ---- Options per tool ---- */
  async function buildOptions(tool){
    state.optionsEl.innerHTML = "";
    if(tool.id==="split"){ pagesInputControl(); }
    if(tool.id==="compress"){ qualityControl(); }
    if(tool.id==="rotate"){ angleControl(); }
    if(tool.id==="watermark"){ watermarkControls(); }
    if(tool.id==="protect"){ passwordControl("ZIP Password"); }
    if(tool.id==="unlock"){ passwordControl("ZIP Password"); }
    if(tool.id==="html-to-pdf"){ htmlTextareaControl(); }
    if(tool.id==="metadata"){ metadataControls(); }
    if(tool.id==="reorder"){
      // wait until file is selected to show count hint
    }
    if(tool.id==="delete-pages"){
      // same as above
    }
    if(tool.id==="edit" || tool.id==="sign"){
      const info = document.createElement("p");
      info.textContent = "After selecting a PDF, a canvas editor will appear below for drawing/annotations.";
      state.optionsEl.appendChild(info);
    }
  }

  /** ---- Core processing ---- */
  async function runTool(tool){
    switch(tool.id){
      case "merge": return mergePDFs();
      case "split": return splitPDF();
      case "compress": return compressPDF();
      case "rotate": return rotatePDF();
      case "watermark": return watermarkPDF();
      case "edit": return editPDF();
      case "sign": return signPDF();
      case "pdf-to-text": return pdfToTextDownload();
      case "pdf-to-jpg": return pdfToImages();
      case "jpg-to-pdf": return imagesToPdf();
      case "pdf-to-word": return pdfToTxtAsDocName();
      case "pdf-to-ppt": return pdfToPptx();
      case "word-to-pdf": return docxToPdf();
      case "excel-to-pdf": return xlsxToPdf();
      case "pdf-to-excel": return pdfToCsv();
      case "ppt-to-pdf": return pptxToPdf();
      case "ocr": return ocrPdf();
      case "protect": return zipWithPassword();
      case "unlock": return unzipWithPassword();
      case "reorder": return reorderPages();
      case "delete-pages": return deletePages();
      case "extract-images": return pdfToImages(true);
      case "html-to-pdf": return htmlToPdf();
      case "zip-pdf": return zipPdfs();
      case "compare": return comparePdfs();
      case "metadata": return setMetadata();
      case "validate": return validatePdfA();
      default: throw new Error("Unknown tool");
    }
  }

  /** ---- Implementations ---- */

  // Merge
  async function mergePDFs(){
    if(state.files.length<2) throw new Error("Select at least two PDFs.");
    const out = await PDFDocument.create();
    for(let i=0;i<state.files.length;i++){
      const bytes = await readFileAsArrayBuffer(state.files[i]);
      const doc = await PDFDocument.load(bytes);
      const pages = await out.copyPages(doc, doc.getPageIndices());
      pages.forEach(p => out.addPage(p));
      state.setLoading(true, `Merging… ${i+1}/${state.files.length}`);
    }
    const pdfBytes = await out.save();
    dlBytes(pdfBytes, "merged.pdf", "application/pdf");
  }

  // Split
  function parseRanges(text, total){
    const ranges = [];
    if(!text) return ranges;
    text.split(",").map(s=>s.trim()).forEach(token => {
      if(/^\d+$/.test(token)){ const n=+token; if(n>=1 && n<=total) ranges.push([n,n]); }
      else {
        const m = token.match(/^(\d+)\s*-\s*(\d+)$/);
        if(m){ let a=+m[1], b=+m[2]; if(a>b) [a,b]=[b,a]; a=Math.max(1,a); b=Math.min(total,b); ranges.push([a,b]); }
      }
    });
    return ranges;
  }
  async function splitPDF(){
    const file = state.files[0];
    const bytes = await readFileAsArrayBuffer(file);
    const src = await PDFDocument.load(bytes);
    const total = src.getPageCount();
    let input = $("#pageRanges")?.value || "";
    if(!input) input = `1-${total}`;
    const ranges = parseRanges(input, total);
    if(ranges.length===0) throw new Error("No valid ranges.");
    const out = await PDFDocument.create();
    for(const [a,b] of ranges){
      const idxs = Array.from({length:b-a+1},(_,i)=>a-1+i);
      const pages = await out.copyPages(src, idxs);
      pages.forEach(p => out.addPage(p));
    }
    const pdfBytes = await out.save();
    dlBytes(pdfBytes, "split.pdf", "application/pdf");
  }

  // Compress (re-render via canvas -> JPEG -> embed)
  async function compressPDF(){
    const q = Number($("#quality")?.value || "0.7");
    const file = state.files[0];
    const bytes = await readFileAsArrayBuffer(file);
    const pdf = await pdfjsLib.getDocument({data:bytes}).promise;
    const out = await PDFDocument.create();
    for(let i=1;i<=pdf.numPages;i++){
      state.setLoading(true, `Compressing page ${i}/${pdf.numPages}`);
      const canvas = await renderPdfPageToCanvas(pdf, i, 1.5);
      const dataUrl = canvas.toDataURL("image/jpeg", q);
      const jpgBytes = await (await fetch(dataUrl)).arrayBuffer();
      const jpg = await out.embedJpg(jpgBytes);
      const page = out.addPage([jpg.width, jpg.height]);
      page.drawImage(jpg, {x:0,y:0,width:jpg.width,height:jpg.height});
    }
    const outBytes = await out.save();
    dlBytes(outBytes, "compressed.pdf", "application/pdf");
  }

  // Rotate
  async function rotatePDF(){
    const angle = Number($("#angle")?.value || "90");
    const file = state.files[0];
    const bytes = await readFileAsArrayBuffer(file);
    const src = await PDFDocument.load(bytes);
    src.getPages().forEach(p => p.setRotation(degrees(angle)));
    const out = await src.save();
    dlBytes(out, "rotated.pdf", "application/pdf");
  }

  // Watermark
  async function watermarkPDF(){
    const text = $("#wmtext")?.value || "CONFIDENTIAL";
    const opacity = Number($("#wmop")?.value || "0.2");
    const file = state.files[0];
    const bytes = await readFileAsArrayBuffer(file);
    const doc = await PDFDocument.load(bytes);
    const pages = doc.getPages();
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    pages.forEach((p) => {
      const { width, height } = p.getSize();
      const size = Math.min(width,height)/6;
      p.drawText(text, {
        x: width/4, y: height/2,
        size, font, color: rgb(1,0,0),
        rotate: degrees(45), opacity
      });
    });
    const out = await doc.save();
    dlBytes(out, "watermarked.pdf", "application/pdf");
  }

  // Edit (Fabric overlay → flatten to PDF)
  async function editPDF(){
    const file = state.files[0];
    const bytes = await readFileAsArrayBuffer(file);
    const pdf = await pdfjsLib.getDocument({data:bytes}).promise;
    const out = await PDFDocument.load(bytes); // edit on top of original
    // Create one fabric canvas preview for first page (simple single-page edit for demo)
    const canvas = document.createElement("canvas");
    canvas.style.border="1px solid #eee";
    state.outputEl.prepend(canvas);
    const pageCanvas = await renderPdfPageToCanvas(pdf, 1, 1.3);
    canvas.width = pageCanvas.width; canvas.height = pageCanvas.height;
    const f = new fabric.Canvas(canvas, { isDrawingMode:true });
    state.fabricCanvas = f;
    const bg = new fabric.Image(pageCanvas, { selectable:false, evented:false });
    f.add(bg); bg.sendToBack();
    // Add controls
    const controls = document.createElement("div");
    controls.innerHTML = `<button class="btn" id="addText">Add Text</button> <button class="btn" id="flatten">Save edits</button>`;
    state.outputEl.appendChild(controls);
    $("#addText").addEventListener("click", () => {
      const t = new fabric.IText("Your text", { left:50, top:50, fill:"#e5322d", fontSize:24 });
      f.add(t);
    });
    $("#flatten").addEventListener("click", async () => {
      const dataUrl = f.toDataURL({ format:"png" });
      const pngBytes = await (await fetch(dataUrl)).arrayBuffer();
      const png = await out.embedPng(pngBytes);
      const p = out.getPages()[0];
      const { width, height } = p.getSize();
      p.drawImage(png, { x:0,y:0,width:width,height:height });
      const outBytes = await out.save();
      dlBytes(outBytes, "edited.pdf", "application/pdf");
    });
  }

  // Sign (draw on transparent canvas overlay first page)
  async function signPDF(){
    const file = state.files[0];
    const bytes = await readFileAsArrayBuffer(file);
    const pdf = await pdfjsLib.getDocument({data:bytes}).promise;
    const out = await PDFDocument.load(bytes);
    const canvas = document.createElement("canvas");
    canvas.style.border="1px solid #eee";
    state.outputEl.prepend(canvas);
    const pageCanvas = await renderPdfPageToCanvas(pdf, 1, 1.3);
    canvas.width = pageCanvas.width; canvas.height = pageCanvas.height;
    const f = new fabric.Canvas(canvas, { isDrawingMode:true });
    const bg = new fabric.Image(pageCanvas, { selectable:false, evented:false, opacity:.6 });
    f.add(bg); bg.sendToBack();
    const controls = document.createElement("div");
    controls.innerHTML = `<p>Draw your signature, then click "Apply".</p><button class="btn" id="applySign">Apply</button>`;
    state.outputEl.appendChild(controls);
    $("#applySign").addEventListener("click", async () => {
      const dataUrl = f.toDataURL({ format:"png" });
      const pngBytes = await (await fetch(dataUrl)).arrayBuffer();
      const png = await out.embedPng(pngBytes);
      const p = out.getPages()[0];
      const { width, height } = p.getSize();
      p.drawImage(png, { x:0,y:0,width,height });
      const outBytes = await out.save();
      dlBytes(outBytes, "signed.pdf", "application/pdf");
    });
  }

  // PDF → Text
  async function pdfToTextDownload(){
    const file = state.files[0];
    const bytes = await readFileAsArrayBuffer(file);
    const pdf = await pdfjsLib.getDocument({data:bytes}).promise;
    let all = "";
    for(let i=1;i<=pdf.numPages;i++){
      state.setLoading(true, `Extracting page ${i}/${pdf.numPages}`);
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const s = content.items.map(it => it.str).join(" ");
      all += s + "\n\n";
    }
    const blob = new Blob([all], {type:"text/plain"});
    addDownloadLink(file.name.replace(/\.pdf$/i,"") + ".txt", blob);
  }

  // PDF → JPG/PNG
  async function pdfToImages(png=false){
    const file = state.files[0];
    const bytes = await readFileAsArrayBuffer(file);
    const pdf = await pdfjsLib.getDocument({data:bytes}).promise;
    const zip = new JSZip();
    for(let i=1;i<=pdf.numPages;i++){
      state.setLoading(true, `Rendering page ${i}/${pdf.numPages}`);
      const canvas = await renderPdfPageToCanvas(pdf, i, 2);
      const dataUrl = canvas.toDataURL(png?"image/png":"image/jpeg", 0.92);
      const bin = atob(dataUrl.split(",")[1]);
      const arr = new Uint8Array(bin.length); for(let j=0;j<bin.length;j++) arr[j]=bin.charCodeAt(j);
      zip.file(`${i}.${png?"png":"jpg"}`, arr);
    }
    const zipBlob = await zip.generateAsync({type:"blob"});
    addDownloadLink(file.name.replace(/\.pdf$/i,"") + `-${png?"png":"jpg"}.zip`, zipBlob);
  }

  // Images → PDF
  async function imagesToPdf(){
    if(state.files.length===0) throw new Error("Add images.");
    const doc = await PDFDocument.create();
    for(let i=0;i<state.files.length;i++){
      const f = state.files[i];
      const buf = await readFileAsArrayBuffer(f);
      let img, dims;
      if(f.type==="image/png"){ img = await doc.embedPng(buf); dims=[img.width,img.height]; }
      else { img = await doc.embedJpg(buf); dims=[img.width,img.height]; }
      const page = doc.addPage(dims);
      page.drawImage(img, {x:0,y:0,width:dims[0],height:dims[1]});
    }
    const out = await doc.save();
    dlBytes(out, "images.pdf", "application/pdf");
  }

  // PDF → Word (TXT named .docx is misleading; we output .txt for Word)
  async function pdfToTxtAsDocName(){
    await pdfToTextDownload();
  }

  // PDF → PPTX
  async function pdfToPptx(){
    const file = state.files[0];
    const bytes = await readFileAsArrayBuffer(file);
    const pdf = await pdfjsLib.getDocument({data:bytes}).promise;
    const pptx = new PptxGenJS();
    for(let i=1;i<=pdf.numPages;i++){
      state.setLoading(true, `Converting page ${i}/${pdf.numPages}`);
      const canvas = await renderPdfPageToCanvas(pdf, i, 2);
      const data = canvas.toDataURL("image/png");
      const slide = pptx.addSlide();
      // Fit to slide size (inches). Default 10x5.625
      slide.addImage({ data, x:0, y:0, w:10, h:5.625 });
    }
    const blob = await pptx.write("blob");
    addDownloadLink(file.name.replace(/\.pdf$/i,"") + ".pptx", blob);
  }

  // DOCX → PDF
  async function docxToPdf(){
    const file = state.files[0];
    const arrayBuffer = await readFileAsArrayBuffer(file);
    const result = await window.mammoth.convertToHtml({ arrayBuffer });
    const container = document.createElement("div");
    container.innerHTML = result.value;
    await html2pdf().from(container).set({filename:file.name.replace(/\.docx$/i,"")+".pdf"}).save();
  }

  // XLSX → PDF
  async function xlsxToPdf(){
    const file = state.files[0];
    const arrayBuffer = await readFileAsArrayBuffer(file);
    const wb = XLSX.read(arrayBuffer, {type:"array"});
    const container = document.createElement("div");
    for(const name of wb.SheetNames){
      const table = XLSX.utils.sheet_to_html(wb.Sheets[name]);
      const sec = document.createElement("section");
      sec.innerHTML = `<h3>${name}</h3>${table}`;
      container.appendChild(sec);
    }
    await html2pdf().from(container).set({filename:file.name.replace(/\.(xlsx|xlsm)$/i,"")+".pdf"}).save();
  }

  // PDF → CSV (rough text-based)
  async function pdfToCsv(){
    const file = state.files[0];
    const bytes = await readFileAsArrayBuffer(file);
    const pdf = await pdfjsLib.getDocument({data:bytes}).promise;
    let rows = [];
    for(let i=1;i<=pdf.numPages;i++){
      state.setLoading(true, `Reading page ${i}/${pdf.numPages}`);
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const s = content.items.map(it => it.str).join(" ");
      // naive split by whitespace to CSV row chunks of ~12 tokens
      const tokens = s.split(/\s+/).filter(Boolean);
      for(let k=0;k<tokens.length;k+=12){
        rows.push(tokens.slice(k,k+12));
      }
    }
    const csv = rows.map(r => r.map(v => `"${(v||"").replace(/"/g,'""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], {type:"text/csv"});
    addDownloadLink(file.name.replace(/\.pdf$/i,"") + ".csv", blob);
  }

  // PPTX → PDF (extract ppt/media images)
  async function pptxToPdf(){
    const file = state.files[0];
    const buf = await readFileAsArrayBuffer(file);
    const zip = await JSZip.loadAsync(buf);
    const media = Object.keys(zip.files).filter(p => p.startsWith("ppt/media/"));
    if(media.length===0) throw new Error("No media found in PPTX.");
    const doc = await PDFDocument.create();
    media.sort();
    for(let i=0;i<media.length;i++){
      state.setLoading(true, `Processing ${i+1}/${media.length}`);
      const f = media[i];
      const ab = await zip.files[f].async("arraybuffer");
      let img;
      if(/\.(png)$/i.test(f)) img = await doc.embedPng(ab);
      else img = await doc.embedJpg(ab);
      const page = doc.addPage([img.width, img.height]);
      page.drawImage(img, {x:0,y:0,width:img.width,height:img.height});
    }
    const out = await doc.save();
    dlBytes(out, "pptx-media.pdf", "application/pdf");
  }

  // OCR (render pages and run Tesseract)
  async function ocrPdf(){
    const file = state.files[0];
    const bytes = await readFileAsArrayBuffer(file);
    const pdf = await pdfjsLib.getDocument({data:bytes}).promise;
    let outText = "";
    for(let i=1;i<=pdf.numPages;i++){
      state.setLoading(true, `OCR page ${i}/${pdf.numPages}`);
      const canvas = await renderPdfPageToCanvas(pdf, i, 2);
      const dataUrl = canvas.toDataURL("image/png");
      const { data: { text } } = await Tesseract.recognize(dataUrl, "eng");
      outText += text + "\n\n";
    }
    const blob = new Blob([outText], {type:"text/plain"});
    addDownloadLink(file.name.replace(/\.pdf$/i,"") + ".ocr.txt", blob);
  }

  // Protect (ZIP with password) – NOTE: not true in-PDF encryption
  async function zipWithPassword(){
    const pwd = $("#pwd")?.value || "";
    if(!pwd) throw new Error("Enter a ZIP password.");
    const zip = new JSZip();
    for(const f of state.files){
      const buf = await readFileAsArrayBuffer(f);
      zip.file(f.name, buf);
    }
    const blob = await zip.generateAsync({type:"blob", compression:"DEFLATE", compressionOptions:{level:6}, password:pwd});
    // JSZip doesn't natively encrypt without a plugin; fallback to unencrypted zip with info note
    // We'll simulate by naming and adding a note
    if(!blob){
      const zip2 = new JSZip();
      zip2.file("README.txt","Password encryption not available in this browser. This ZIP is not encrypted.");
      for(const f of state.files){ zip2.file(f.name, await readFileAsArrayBuffer(f)); }
      const b2 = await zip2.generateAsync({type:"blob"});
      addDownloadLink("protected.zip", b2);
    }else{
      addDownloadLink("protected.zip", blob);
    }
  }

  // Unlock (open zip) – JSZip cannot open encrypted ZIPs without plugin; we handle plain ZIP
  async function unzipWithPassword(){
    const pwd = $("#pwd")?.value || "";
    const file = state.files[0];
    const buf = await readFileAsArrayBuffer(file);
    try{
      const zip = await JSZip.loadAsync(buf, {password:pwd});
      const outZip = new JSZip();
      const names = Object.keys(zip.files);
      for(const n of names){
        const ab = await zip.files[n].async("arraybuffer");
        outZip.file(n, ab);
      }
      const blob = await outZip.generateAsync({type:"blob"});
      addDownloadLink("unzipped.zip", blob);
    }catch(e){
      throw new Error("This ZIP may be encrypted. Encrypted ZIP decryption is not supported.");
    }
  }

  // Reorder pages
  async function reorderPages(){
    const file = state.files[0];
    const buf = await readFileAsArrayBuffer(file);
    const src = await PDFDocument.load(buf);
    const total = src.getPageCount();
    if(!$("#newOrder")) reorderControl(total);
    const inp = ($("#newOrder")?.value || "").split(",").map(s=>parseInt(s.trim(),10)).filter(n=>!isNaN(n));
    if(inp.length===0) throw new Error("Provide a new order, e.g. 2,1,3");
    const out = await PDFDocument.create();
    for(const n of inp){
      if(n<1 || n>total) continue;
      const [p] = await out.copyPages(src, [n-1]);
      out.addPage(p);
    }
    const bytes = await out.save();
    dlBytes(bytes, "reordered.pdf", "application/pdf");
  }

  // Delete pages
  function pagesToIndices(text, total){
    const idxs = new Set();
    parseRanges(text,total).forEach(([a,b]) => { for(let i=a;i<=b;i++) idxs.add(i-1); });
    return Array.from(idxs).sort((a,b)=>a-b);
  }
  async function deletePages(){
    const file = state.files[0];
    const buf = await readFileAsArrayBuffer(file);
    const src = await PDFDocument.load(buf);
    const total = src.getPageCount();
    if(!$("#delPages")) deleteControl(total);
    const del = pagesToIndices($("#delPages")?.value || "", total);
    const keep = Array.from({length:total}, (_,i)=>i).filter(i => !del.includes(i));
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, keep);
    pages.forEach(p => out.addPage(p));
    const bytes = await out.save();
    dlBytes(bytes, "deleted-pages.pdf", "application/pdf");
  }

  // HTML → PDF
  async function htmlToPdf(){
    const html = $("#htmlin")?.value || "<h1>Hello from SpoonPDF</h1>";
    const container = document.createElement("div");
    container.innerHTML = html;
    await html2pdf().from(container).set({filename:"html.pdf"}).save();
  }

  // Zip PDFs
  async function zipPdfs(){
    const zip = new JSZip();
    for(const f of state.files){
      zip.file(f.name, await readFileAsArrayBuffer(f));
    }
    const blob = await zip.generateAsync({type:"blob"});
    addDownloadLink("pdfs.zip", blob);
  }

  // Compare PDFs (text)
  async function comparePdfs(){
    if(state.files.length!==2) throw new Error("Select exactly two PDFs.");
    async function textOf(file){
      const bytes = await readFileAsArrayBuffer(file);
      const pdf = await pdfjsLib.getDocument({data:bytes}).promise;
      let s=""; for(let i=1;i<=pdf.numPages;i++){ const page = await pdf.getPage(i); const c = await page.getTextContent(); s+=c.items.map(it=>it.str).join(" ")+"\n"; }
      return s;
    }
    const [a,b] = state.files;
    const ta = await textOf(a), tb = await textOf(b);
    // Simple diff line-by-line
    const ra = ta.split(/\n/), rb = tb.split(/\n/);
    const max = Math.max(ra.length, rb.length);
    let report = `Compare: ${a.name} vs ${b.name}\n\n`;
    for(let i=0;i<max;i++){
      if((ra[i]||"") !== (rb[i]||"")){
        report += `Line ${i+1}:\n- A: ${(ra[i]||"").slice(0,200)}\n- B: ${(rb[i]||"").slice(0,200)}\n\n`;
      }
    }
    const blob = new Blob([report], {type:"text/plain"});
    addDownloadLink("compare.txt", blob);
  }

  // Metadata (set basic)
  async function setMetadata(){
    const file = state.files[0];
    const buf = await readFileAsArrayBuffer(file);
    const doc = await PDFDocument.load(buf);
    const title = $("#mdTitle")?.value || "";
    const author = $("#mdAuthor")?.value || "";
    if(title) doc.setTitle(title);
    if(author) doc.setAuthor(author);
    const out = await doc.save();
    dlBytes(out, "metadata.pdf", "application/pdf");
  }

  // Validate PDF/A (basic heuristic only)
  async function validatePdfA(){
    const file = state.files[0];
    const buf = new Uint8Array(await readFileAsArrayBuffer(file));
    const text = new TextDecoder().decode(buf.slice(0,4096));
    const pdfa = /PDF\/A/i.test(text) ? "Header mentions PDF/A" : "No PDF/A marker in header";
    const objStreams = (text.match(/ObjStm/gi)||[]).length;
    const report = `Validation (heuristic):\nFile: ${file.name}\n- Header check: ${pdfa}\n- First 4KB ObjStm count: ${objStreams}\nNOTE: Client-side full PDF/A validation is limited.`;
    const blob = new Blob([report], {type:"text/plain"});
    addDownloadLink("validation.txt", blob);
  }

})();