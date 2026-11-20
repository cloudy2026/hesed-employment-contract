"use strict";

const previewStage = document.querySelector("#preview");
const zoomInput = document.querySelector("#view-zoom");
const zoomValue = document.querySelector("#zoom-value");
const viewSettings = document.querySelector("#view-settings");
const viewKey = "hesed-contract.document-view";
let viewPreference = {mode:"normal",zoom:100};
try {
  const saved = JSON.parse(localStorage.getItem(viewKey));
  if (saved?.mode === "pages") viewPreference.mode = "pages";
  if (Number.isFinite(saved?.zoom)) viewPreference.zoom = saved.zoom;
} catch {
  // View settings remain available for the current tab.
}

function updatePreviewWidth() {
  const css = getComputedStyle(previewStage);
  const available = previewStage.clientWidth - parseFloat(css.paddingLeft || "0") - parseFloat(css.paddingRight || "0");
  if (available > 0) paper.style.setProperty("--preview-available",available + "px");
}

function setDocumentView(mode,zoom,save = true) {
  zoom = Math.min(200,Math.max(50,Math.round(zoom / 5) * 5));
  viewPreference = {mode,zoom};
  previewStage.dataset.documentView = mode;
  paper.style.setProperty("--preview-zoom",String(zoom / 100));
  zoomInput.value = String(zoom);
  zoomValue.value = zoom + "%";
  viewSettings.querySelector('input[value="' + mode + '"]').checked = true;
  if (save) {
    scheduleLayout();
    try { localStorage.setItem(viewKey,JSON.stringify(viewPreference)); } catch {}
  }
}

const printSettings = document.querySelector("#print-settings");
const printForm = document.querySelector("#print-form");
const printOutput = document.querySelector("#print-output");
const printSummary = document.querySelector("#print-summary");
const printError = document.querySelector("#print-error");
const printButton = document.querySelector("#print-submit");
const printRange = document.querySelector("#print-range");
const printFirst = document.querySelector("#print-first");
const printLast = document.querySelector("#print-last");
const printRangeFields = document.querySelector("#print-range-fields");
const printDirection = document.querySelector("#print-direction");
const printPaper = document.querySelector("#print-paper");
const printMargins = document.querySelector("#print-margins");
const printMarginFields = document.querySelector("#print-margin-fields");
const printFit = document.querySelector("#print-fit");
const printScale = document.querySelector("#print-scale");
const printScaleField = document.querySelector("#print-scale-field");
const marginInputs = [...printMarginFields.querySelectorAll("input")];
const paginationTools = document.querySelector("#pagination-tools");
const paginationHint = document.querySelector("#pagination-hint");
const breakSection = document.querySelector("#break-section");
const breakAdd = document.querySelector("#break-add");
const breakAuto = document.querySelector("#break-auto");
const previewCanvas = document.querySelector("#print-preview-content");
const previewViewport = document.querySelector("#print-preview-viewport");
const previewPaper = document.querySelector("#print-preview-paper");
const previewNumber = document.querySelector("#print-preview-page");
const prevPage = document.querySelector("#print-prev");
const nextPage = document.querySelector("#print-next");
const paperSizes = {a4:[210,297], a5:[148,210], b5:[182,257], letter:[215.9,279.4], legal:[215.9,355.6]};
const marginSizes = {normal:[11,12,11,12], narrow:[7,8,7,8], wide:[18,20,18,20]};
const layoutSettings = [printDirection,printPaper,printMargins,printFit,printScale,...marginInputs];
const layoutKey = "hesed-contract.print-layout";
const pixelsPerMm = 96 / 25.4;
const printStyle = element("style");
document.head.append(printStyle);
const measure = element("div",{className:"paper print-output print-measure",ariaHidden:"true"});
document.body.append(measure);
let layoutFrame = 0;
let visibleBreaks = [];
let chosenLayout;
let previewIndex = 0;
let currentPrint;
let dragging;
let restoreBreakFocus;
let lastPhotoPositions = [];

try {
  const saved = JSON.parse(localStorage.getItem(layoutKey));
  if (saved) for (const field of layoutSettings) {
    const value = saved[field.id];
    if (value == null || (field.tagName === "SELECT" && ![...field.options].some(option => option.value === value))) continue;
    field.value = value;
  }
} catch {}
function rememberLayout() {
  try { localStorage.setItem(layoutKey,JSON.stringify(Object.fromEntries(layoutSettings.map(field => [field.id,field.value])))); } catch {}
}

function articleNodes() {
  return [...paper.querySelectorAll(".page-sheet > .block-wrap")];
}

function articleId(article) { return article.querySelector(".block").dataset.id; }
function articleName(article) { return article.querySelector(".block").dataset.name; }

function readLayout() {
  const [short,long] = paperSizes[printPaper.value];
  const [width,height] = printDirection.value === "landscape" ? [long,short] : [short,long];
  const margins = marginSizes[printMargins.value] || marginInputs.map(input => input.valueAsNumber);
  if (margins.some(value => !Number.isFinite(value) || value < 0 || value > 40)) {
    throw new Error("여백은 각 방향에 0~40mm를 입력하세요.");
  }
  const [top,right,bottom,left] = margins;
  const fit = printFit.value;
  const customScale = printScale.valueAsNumber;
  if (fit === "scaled" && (!Number.isFinite(customScale) || customScale < 50 || customScale > 150)) {
    throw new Error("인쇄 배율은 50~150%를 입력하세요.");
  }
  const printWidth = (width - left - right) * pixelsPerMm;
  const printHeight = (height - top - bottom) * pixelsPerMm - 3;
  const widthScale = Math.min(1,printWidth / (186 * pixelsPerMm));
  const scale = fit === "scaled" ? customScale / 100 : fit === "actual" ? 1 : widthScale;
  return {width,height,margins,printWidth,printHeight,fit,scale};
}

function cloneArticle(article) {
  const clone = article.cloneNode(true);
  for (const node of clone.querySelectorAll(".block-chrome,.insert,.image-grip,.image-resize")) node.remove();
  return clone;
}

const photoAnchors = "h2,h3,p,li,td,th";

function sectionBounds(section) {
  const rect = section.getBoundingClientRect();
  const scale = rect.width / (section.offsetWidth || rect.width || 1);
  const style = getComputedStyle(section);
  const paddingLeft = (parseFloat(style.paddingLeft) || 0) * scale;
  const paddingRight = (parseFloat(style.paddingRight) || 0) * scale;
  return {rect,left:rect.left + paddingLeft,width:rect.width - paddingLeft - paddingRight};
}

function capturePhotoPositions(articles) {
  const sections = articles.map(article => {
    const node = article.querySelector(".block");
    return {node,...sectionBounds(node)};
  });
  const positions = [];
  for (const host of sections) {
    if (!host.width) continue;
    for (const photo of host.node.querySelectorAll(".image-floating:not([hidden])")) {
      const {left,top,width} = photo.getBoundingClientRect();
      if (!width) continue;
      // A photo can be dragged over a different section or onto a different print page.
      const distance = ({rect}) => Math.max(0,rect.top - top,top - rect.bottom);
      const target = sections.reduce((nearest,section) =>
        section.width > 0 && distance(section) < distance(nearest) ? section : nearest,host);
      const anchors = [...target.node.querySelectorAll(photoAnchors)];
      let anchorIndex = -1;
      let anchorDistance = Infinity;
      let anchorBox;
      for (const [index,anchor] of anchors.entries()) {
        const box = anchor.getBoundingClientRect();
        if (!box.height) continue;
        const gap = Math.max(0,box.top - top,top - box.bottom);
        if (gap < anchorDistance) {
          anchorIndex = index;
          anchorDistance = gap;
          anchorBox = box;
        }
      }
      const withinText = anchorBox && !anchorDistance;
      positions.push({
        key:photo.dataset.imageObject,
        host:host.node.dataset.id,
        target:target.node.dataset.id,
        x:(left - target.left) / target.width,
        width:width / target.width,
        anchor:anchorIndex,
        line:withinText ? (top - anchorBox.top) / anchorBox.height : null,
        y:(top - (anchorBox?.top ?? target.rect.top)) / target.width
      });
    }
  }
  return positions;
}

function placePrintedPhotos(positions,sheet) {
  if (!positions.length) return;
  const sections = new Map([...sheet.querySelectorAll(".block")].map(section => [section.dataset.id,section]));
  const sources = new Map(articleNodes().map(article => [articleId(article),article]));
  const photos = positions.map(position => ({
    position,
    photo:[...(sections.get(position.host)?.querySelectorAll(".image-floating") ?? [])]
      .find(image => image.dataset.imageObject === position.key)
  }));
  for (const {position,photo} of photos) {
    const target = sections.get(position.target);
    if (!target) {
      photo?.remove();
      continue;
    }
    const original = photo || [...(sources.get(position.host)?.querySelectorAll(".image-floating") ?? [])]
      .find(image => image.dataset.imageObject === position.key)?.cloneNode(true);
    if (!original) continue;
    if (original !== photo) original.querySelectorAll(".image-grip,.image-resize").forEach(control => control.remove());
    const area = sectionBounds(target);
    const anchor = target.querySelectorAll(photoAnchors)[position.anchor]?.getBoundingClientRect();
    const top = (anchor?.top ?? area.rect.top) +
      (anchor && position.line !== null ? position.line * anchor.height : position.y * area.width);
    target.classList.add("has-floating-images");
    if (original.parentElement !== target) target.append(original);
    original.classList.add("print-positioned-photo");
    original.style.left = area.left - area.rect.left + position.x * area.width + "px";
    original.style.top = top - area.rect.top + "px";
    original.style.width = position.width * area.width + "px";
  }
}

function printableContent(articles,layout) {
  const sheet = element("div",{className:"page-sheet"},...articles.map(cloneArticle));
  const content = element("div",{className:"print-content"},sheet);
  applyContractTypography(content);
  content.style.width = layout.printWidth + "px";
  const styles = [...content.querySelectorAll("[style]")].filter(node => node.style.fontSize.endsWith("px"))
    .map(node => [node,parseFloat(node.style.fontSize)]);
  return {
    content,sheet,
    scale(ratio) {
      content.style.setProperty("--print-scale",String(ratio));
      for (const [node,size] of styles) node.style.fontSize = size * ratio + "px";
    }
  };
}

function automaticGroups(articles,layout) {
  if (!articles.length) return [[]];
  const anchors = new Set(manualPageBreaks || []);
  const fixed = manualPageBreaks !== null && (layout.fit === "page" || layout.fit === "single");
  const printed = printableContent(articles,layout);
  printed.scale(layout.scale);
  measure.replaceChildren(printed.content);
  const heights = [...printed.sheet.children].map(node => node.getBoundingClientRect().height);
  measure.replaceChildren();
  const groups = [];
  let group = [], used = 0;
  for (const [index,article] of articles.entries()) {
    const height = heights[index];
    const id = articleId(article);
    const next = articles[index + 1];
    const signedHeight = id === "f14" && next && articleId(next) === "sign" && !anchors.has("sign")
      ? height + heights[index + 1] : height;
    const needed = signedHeight <= layout.printHeight ? signedHeight : height;
    if (group.length && (anchors.has(id) || (!fixed && used + needed > layout.printHeight))) {
      groups.push(group);
      group = [];
      used = 0;
    }
    group.push(article);
    used += height;
  }
  if (group.length) groups.push(group);
  return groups;
}

function plannedPrint(layout,adjustRange = false) {
  const articles = articleNodes();
  const photos = capturePhotoPositions(articles);
  lastPhotoPositions = photos;
  const groups = automaticGroups(articles,layout);
  const total = groups.length;
  printFirst.max = printLast.max = String(total);
  if (adjustRange) {
    const first = Math.min(total,Math.max(1,Number(printFirst.value) || 1));
    printFirst.value = String(first);
    printLast.value = String(Math.min(total,Math.max(first,Number(printLast.value) || 1)));
  }
  const first = printRange.value === "all" ? 1 : printFirst.valueAsNumber;
  const last = printRange.value === "all" ? total : printLast.valueAsNumber;
  if (!Number.isInteger(first) || !Number.isInteger(last) || first < 1 || first > last || last > total) {
    throw new Error("1쪽부터 " + total + "쪽 사이에서 인쇄할 범위를 선택하세요.");
  }
  const selected = groups.slice(first - 1,last);
  return {layout,first,last,photos,groups:layout.fit === "single" ? [selected.flat()] : selected};
}

function fitPlacement(articles,layout,photos) {
  const placement = element("div",{className:"print-placement"});
  const printed = printableContent(articles,layout);
  placement.append(printed.content);
  let scale = layout.scale;
  const fitHeight = layout.fit === "page" || layout.fit === "single";
  if (fitHeight) placement.dataset.fit = "sheet";
  printed.scale(scale);
  if (!articles.length) return placement;
  measure.replaceChildren(placement);
  if (fitHeight) {
    for (let pass = 0; pass < 4; pass++) {
      const height = printed.content.getBoundingClientRect().height;
      if (height <= layout.printHeight) break;
      scale *= layout.printHeight / (height + 2);
      printed.scale(scale);
    }
  }
  placement.dataset.overflow = String(printed.content.getBoundingClientRect().height > layout.printHeight + 2);
  placePrintedPhotos(photos,printed.sheet);
  measure.replaceChildren();
  return placement;
}

function fitPreviewWidth() {
  const width = parseFloat(previewPaper.style.width);
  if (!width) return;
  const room = previewViewport.clientWidth - 20;
  if (room > 0) previewPaper.style.zoom = String(Math.min(1,room / width));
}

function showPrintPage() {
  if (!currentPrint) return;
  const {layout,groups,photos} = currentPrint;
  previewIndex = Math.max(0,Math.min(previewIndex,groups.length - 1));
  const placement = fitPlacement(groups[previewIndex],layout,photos);
  previewCanvas.replaceChildren(placement);
  previewPaper.style.width = layout.width * pixelsPerMm + "px";
  previewPaper.style.minHeight = layout.height * pixelsPerMm + "px";
  previewPaper.style.padding = layout.margins.map(value => value * pixelsPerMm + "px").join(" ");
  fitPreviewWidth();
  previewNumber.value = (previewIndex + 1) + " / " + groups.length + "쪽";
  prevPage.disabled = previewIndex === 0;
  nextPage.disabled = previewIndex === groups.length - 1;
  if (placement.dataset.overflow === "true") {
    printSummary.textContent += " · 긴 섹션은 인쇄 시 다음 용지로 이어질 수 있습니다.";
  }
}
prevPage.addEventListener("click",() => { previewIndex--; refreshPrintPreview(); });
nextPage.addEventListener("click",() => { previewIndex++; refreshPrintPreview(); });
if (typeof ResizeObserver === "function") new ResizeObserver(fitPreviewWidth).observe(previewViewport);

function refreshPrintPreview(adjustRange = false) {
  printRangeFields.hidden = printRange.value !== "range";
  for (const field of [printFirst,printLast]) field.disabled = printRangeFields.hidden;
  printMarginFields.hidden = printMargins.value !== "custom";
  for (const field of marginInputs) field.disabled = printMarginFields.hidden;
  printScaleField.hidden = printFit.value !== "scaled";
  printScale.disabled = printScaleField.hidden;
  try {
    currentPrint = plannedPrint(readLayout(),adjustRange);
    const {first,last,groups,layout} = currentPrint;
    printSummary.textContent = (first === last ? first + "쪽" : first + "–" + last + "쪽") +
      " 선택 · 출력 " + groups.length + "쪽 · " + won.format(layout.width) + " × " + won.format(layout.height) + "mm";
    printError.hidden = true;
    printButton.disabled = false;
    showPrintPage();
  } catch (error) {
    currentPrint = null;
    previewCanvas.replaceChildren();
    previewNumber.value = "—";
    prevPage.disabled = nextPage.disabled = true;
    printSummary.textContent = "";
    printError.textContent = error.message;
    printError.hidden = false;
    printButton.disabled = true;
  }
}

function preparePrint({layout,groups,photos}) {
  printStyle.textContent = "@media print { @page { size: " + layout.width + "mm " + layout.height +
    "mm; margin: " + layout.margins.map(value => value + "mm").join(" ") + "; } }";
  printOutput.replaceChildren(...groups.map(articles => fitPlacement(articles,layout,photos)));
}

function clearPrintOutput() {
  printOutput.replaceChildren();
  printStyle.textContent = "";
}

function activeBreaks() {
  return manualPageBreaks === null ? visibleBreaks.slice() : manualPageBreaks.slice();
}

function setBreaks(anchors,targetFocus) {
  if (anchors && chosenLayout.fit === "single") {
    printFit.value = "page";
    chosenLayout = readLayout();
    rememberLayout();
  }
  restoreBreakFocus = targetFocus;
  editNow(() => { manualPageBreaks = anchors; });
}

function moveBreak(from,to) {
  if (from === to) return;
  const anchors = activeBreaks().filter(id => id !== from);
  setBreaks([...new Set([...anchors,to])],to);
}

function splitHandle(anchor,index) {
  const handle = element("button",{type:"button",className:"tool break-handle"},"경계 이동");
  const remove = addControl("경계 제거",() => setBreaks(activeBreaks().filter(id => id !== anchor)));
  const marker = element("div",{className:"page-marker"},element("span",{className:"page-label"},index + "쪽 시작"),handle,remove);
  handle.dataset.breakHandle = anchor;
  handle.setAttribute("aria-label",index + "쪽 경계 이동");
  handle.title = "끌어서 옮기거나 위·아래 방향키를 사용하세요.";
  handle.addEventListener("keydown",event => {
    const direction = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!direction) return;
    event.preventDefault();
    const ids = articleNodes().map(articleId);
    const to = ids[ids.indexOf(anchor) + direction];
    if (to && to !== ids[0] && !visibleBreaks.includes(to)) moveBreak(anchor,to);
  });
  marker.addEventListener("pointerdown",event => {
    if (event.button !== 0 || dragging || event.target.closest("button") === remove) return;
    dragging = {anchor,pointer:event.pointerId,startY:event.clientY,target:null};
    marker.setPointerCapture?.(event.pointerId);
    handle.classList.add("dragging");
  });
  marker.addEventListener("pointermove",event => {
    if (dragging?.pointer !== event.pointerId || Math.abs(event.clientY - dragging.startY) < 5) return;
    const candidates = articleNodes().slice(1).filter(article => !visibleBreaks.includes(articleId(article)) || articleId(article) === anchor);
    let nearest;
    let distance = Infinity;
    for (const article of candidates) {
      const delta = Math.abs(article.getBoundingClientRect().top - event.clientY);
      if (delta < distance) { distance = delta; nearest = article; }
    }
    dragging.target?.classList.remove("break-target");
    dragging.target = nearest;
    nearest?.classList.add("break-target");
  });
  function drop(event) {
    if (dragging?.pointer !== event.pointerId) return;
    const target = dragging.target;
    dragging = null;
    handle.classList.remove("dragging");
    target?.classList.remove("break-target");
    if (target && event.type === "pointerup") moveBreak(anchor,articleId(target));
  }
  marker.addEventListener("pointerup",drop);
  marker.addEventListener("pointercancel",drop);
  marker.addEventListener("lostpointercapture",drop);
  return marker;
}

function layoutBook() {
  const usePages = viewPreference.mode === "pages";
  paginationTools.hidden = !usePages;
  const articles = articleNodes();
  const groups = usePages && chosenLayout.fit !== "single" ? automaticGroups(articles,chosenLayout) : [articles];
  visibleBreaks = groups.slice(1).map(group => articleId(group[0]));
  if (usePages) {
    paginationHint.textContent = chosenLayout.fit === "single"
      ? "전체 한 장에 맞춤이 적용되어 있습니다."
      : groups.length + "쪽 · 파란 페이지 경계를 끌거나 방향키로 옮길 수 있어요.";
    const candidate = breakSection.value;
    const options = articles.slice(1).filter(article => !visibleBreaks.includes(articleId(article)));
    breakSection.replaceChildren(...options.map(article => new Option(articleName(article),articleId(article))));
    if (options.some(article => articleId(article) === candidate)) breakSection.value = candidate;
    breakAdd.disabled = !options.length;
    breakAuto.disabled = manualPageBreaks === null;
  }
  const keys = groups.map(group => JSON.stringify([usePages,...group.map(articleId)]));
  if (paper.children.length === keys.length &&
    keys.every((key,index) => paper.children[index].dataset.layout === key)) return;
  const focused = paper.contains(document.activeElement) ? document.activeElement : null;
  const pages = groups.map((group,index) => {
    const page = element("section",{className:"paper-page"});
    page.dataset.layout = keys[index];
    if (usePages && index === 0) page.append(element("div",{className:"page-label"},"1쪽"));
    if (usePages && index > 0) page.append(splitHandle(articleId(group[0]),index + 1));
    page.append(element("div",{className:"page-sheet"},...group));
    return page;
  });
  paper.replaceChildren(...pages);
  if (focused?.isConnected) focused.focus({preventScroll:true});
  if (restoreBreakFocus) {
    [...paper.querySelectorAll("[data-break-handle]")].find(button => button.dataset.breakHandle === restoreBreakFocus)?.focus({preventScroll:true});
    restoreBreakFocus = undefined;
  }
}

function scheduleLayout() {
  if (layoutFrame) return;
  layoutFrame = requestAnimationFrame(() => {
    layoutFrame = 0;
    if (!dragging) {
      layoutBook();
      if (!matchMedia("print").matches) lastPhotoPositions = capturePhotoPositions(articleNodes());
    }
  });
}
breakAdd.addEventListener("click",() => {
  if (breakSection.value) setBreaks([...new Set([...activeBreaks(),breakSection.value])],breakSection.value);
});
breakAuto.addEventListener("click",() => setBreaks(null));
document.addEventListener("contract-rendered",scheduleLayout);
paper.addEventListener("load",scheduleLayout,true);

function openPrintSettings() {
  previewIndex = 0;
  printSettings.showModal();
  refreshPrintPreview(true);
  document.fonts?.ready.then(() => { if (printSettings.open) refreshPrintPreview(); });
}

document.querySelector("#print").addEventListener("click",openPrintSettings);
printForm.addEventListener("input",event => {
  const changesLayout = layoutSettings.includes(event.target);
  if (changesLayout) {
    try {
      chosenLayout = readLayout();
      rememberLayout();
      scheduleLayout();
    } catch {}
  }
  previewIndex = 0;
  refreshPrintPreview(changesLayout);
});
printForm.addEventListener("submit",async event => {
  event.preventDefault();
  if (printButton.disabled) return;
  printButton.disabled = true;
  try {
    await document.fonts?.ready;
    await Promise.allSettled([...paper.querySelectorAll("img")].map(image => image.decode?.()));
    if (!printSettings.open) return;
    preparePrint(plannedPrint(readLayout()));
    printSettings.close();
    window.print();
  } catch (error) {
    clearPrintOutput();
    printError.textContent = error.message;
    printError.hidden = false;
  } finally {
    printButton.disabled = false;
  }
});
window.addEventListener("beforeprint",() => {
  if (!printOutput.childElementCount) {
    const layout = chosenLayout;
    const articles = articleNodes();
    const photos = matchMedia("print").matches ? lastPhotoPositions : capturePhotoPositions(articles);
    const groups = automaticGroups(articles,layout);
    preparePrint({layout,photos,groups:layout.fit === "single" ? [groups.flat()] : groups});
  }
});
window.addEventListener("afterprint",clearPrintOutput);
try { chosenLayout = readLayout(); } catch {
  for (const field of layoutSettings) {
    field.value = field.tagName === "SELECT" ? field.options[0].value : field.defaultValue;
  }
  chosenLayout = readLayout();
}
setDocumentView(viewPreference.mode,viewPreference.zoom,false);
scheduleLayout();
updatePreviewWidth();
if (typeof ResizeObserver === "function") new ResizeObserver(updatePreviewWidth).observe(previewStage);
document.fonts?.ready.then(scheduleLayout);
viewSettings.addEventListener("change",event => {
  if (event.target.name === "document-view") setDocumentView(event.target.value,viewPreference.zoom);
});
zoomInput.addEventListener("input",() => setDocumentView(viewPreference.mode,Number(zoomInput.value)));
document.querySelector("#zoom-out").addEventListener("click",() => setDocumentView(viewPreference.mode,viewPreference.zoom - 10));
document.querySelector("#zoom-in").addEventListener("click",() => setDocumentView(viewPreference.mode,viewPreference.zoom + 10));
document.querySelector("#zoom-reset").addEventListener("click",() => setDocumentView(viewPreference.mode,100));
