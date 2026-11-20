"use strict";

const imageDefaults = {
  x:0,y:0,scale:1,fit:"contain",zoom:1,horizontal:50,vertical:50,radius:0,front:0
};
const pendingImageFiles = new WeakMap();
const limitImageValue = (value,min,max) => Math.min(max,Math.max(min,value));

function imageLayout(block,key) {
  return {...imageDefaults,...block.imageLayouts?.[key]};
}

function imageLabel(key) {
  return key === "logo" ? "로고" : key.startsWith("signature-") ? "서명 이미지" : "추가한 사진";
}

function updateImageLayout(block,key,changes) {
  block.imageLayouts ||= {};
  block.imageLayouts[key] = {...block.imageLayouts[key],...changes};
}

function imageUploads(block) {
  if (!pendingImageFiles.has(block)) pendingImageFiles.set(block,new Map());
  return pendingImageFiles.get(block);
}

function sectionImage(block,key) {
  return block.insertedImages?.find(image => image.id === key);
}

async function replaceImageFile(block,key,file) {
  if (!file) return;
  if (!["image/png","image/webp","image/jpeg","image/svg+xml"].includes(file.type) ||
    file.size > 12 * 1024 * 1024) {
    note("12MB 이하 PNG, WebP, JPG 또는 SVG 이미지를 선택하세요.");
    return;
  }
  const uploads = imageUploads(block);
  const version = Symbol();
  uploads.set(key,version);
  try {
    const next = await imageData(file);
    await loadImage(next);
    if (uploads.get(key) !== version || !blocks.includes(block)) return;
    editNow(() => {
      if (key === "logo") updateImageLayout(block,key,{source:next,hidden:false});
      else if (key.startsWith("signature")) {
        const signature = parties[Number(key.slice(-1))].signature;
        signature.restore({...signature.snapshot(),url:next,originalUrl:next});
      } else if (key === "photo") block.image = next;
      else {
        const item = sectionImage(block,key);
        if (item) item.src = next;
      }
    });
    if (selection?.id === block.id && selection.image === key) openImageSettings(block.id,key,false);
  } catch {
    if (uploads.get(key) === version) note("이미지를 열 수 없습니다. 다른 파일을 선택하세요.");
  } finally {
    if (uploads.get(key) === version) uploads.delete(key);
  }
}

function insertSectionImages(contained,block) {
  const files = element("input",{type:"file",accept:"image/png,image/webp,image/jpeg,image/svg+xml",multiple:true,hidden:true});
  files.setAttribute("aria-label","섹션 이미지 파일");
  files.addEventListener("change",async () => {
    const selected = Array.from(files.files);
    files.value = "";
    if (!selected.length) return;
    const valid = selected.filter(file => ["image/png","image/webp","image/jpeg","image/svg+xml"].includes(file.type) &&
      file.size <= 12 * 1024 * 1024);
    const loaded = await Promise.allSettled(valid.map(async file => {
      const src = await imageData(file);
      await loadImage(src);
      return {id:"image-" + crypto.randomUUID(),src,name:file.name};
    }));
    if (!blocks.includes(block)) return;
    const images = loaded.filter(result => result.status === "fulfilled").map(result => result.value);
    if (images.length !== selected.length) note("일부 이미지를 열 수 없습니다. 12MB 이하 PNG, WebP, JPG, SVG 파일을 사용하세요.");
    if (!images.length) return;
    editNow(() => {
      block.insertedImages ||= [];
      block.insertedImages.push(...images);
    });
    if (selection?.id === block.id && !selection.image && !selection.field && !selection.copy && !selection.cell) {
      openImageSettings(block.id,images.at(-1).id);
    }
  });
  const panel = element("div",{className:"section-inserted-images"},addControl("＋ 이미지 삽입",() => files.click()),files);
  for (const [index,image] of (block.insertedImages || []).entries()) {
    panel.append(addControl("삽입 이미지 " + (index + 1) + " 설정",
      () => openImageSettings(block.id,image.id),"tool",{title:image.name || "삽입 이미지"}));
  }
  contained.append(panel);
}

function applyImageLayout(frame,layout) {
  frame.dataset.fit = layout.fit;
  frame.dataset.front = String(Boolean(layout.front));
  frame.style.setProperty("--media-layer",layout.front ? Number(layout.front) + 3 : 1);
  frame.dataset.widthUnit = layout.width == null ? "default" : "px";
  frame.hidden = Boolean(layout.hidden);
  frame.style.setProperty("--media-x",layout.x + "px");
  frame.style.setProperty("--media-y",layout.y + "px");
  frame.style.setProperty("--media-scale",layout.scale);
  frame.style.setProperty("--media-zoom",layout.zoom);
  frame.style.setProperty("--media-x-focus",layout.horizontal + "%");
  frame.style.setProperty("--media-y-focus",layout.vertical + "%");
  frame.style.setProperty("--media-radius",layout.radius + "px");
  for (const [property,value] of [["--media-top",layout.marginTop],["--media-bottom",layout.marginBottom],["--media-width-px",layout.width]]) {
    if (value == null) frame.style.removeProperty(property);
    else frame.style.setProperty(property,value + "px");
  }
}

function decorateImages(block,node) {
  for (const item of block.insertedImages || []) {
    const image = element("img",{className:"attachment",src:item.src,alt:"섹션에 삽입한 이미지"});
    image.dataset.insertedImage = item.id;
    node.append(image);
  }
  for (const image of node.querySelectorAll(".contract-logo,.attachment,.signature-image")) {
    const key = image.dataset.insertedImage || (image.classList.contains("contract-logo") ? "logo" :
      image.classList.contains("attachment") ? "photo" :
        "signature-" + image.dataset.signatureParty);
    const layout = imageLayout(block,key);
    if (layout.source && key === "logo") image.src = layout.source;
    image.draggable = false;

    const originalButton = image.parentElement.matches("button") ? image.parentElement : null;
    const surface = originalButton || element("button",{type:"button"});
    const mount = originalButton || image;
    const type = key.startsWith("signature") ? "signature" : key === "logo" ? "logo" : "photo";
    const frame = element("span",{className:"image-object image-" + type});
    frame.dataset.imageObject = key;
    if (type === "photo") {
      node.classList.add("has-floating-images");
      frame.classList.add("image-floating");
      const index = block.insertedImages?.findIndex(item => item.id === key) ?? -1;
      frame.style.setProperty("--media-offset",Math.min(4,Math.max(0,index)) * 12 + "px");
    }
    if (key === "logo" && layout.source) frame.dataset.source = "custom";
    if (key === "logo") {
      const brand = contractBrand(storeSelect.value,documentName.value);
      frame.style.setProperty("--logo-aspect",brand.id === "karis" ? "150.59 / 64.79" : "237.4 / 34.6");
    }
    if (key === "photo" && block.style.imageWidth != null) {
      frame.style.setProperty("--media-width-percent",block.style.imageWidth + "%");
    }
    if (key.startsWith("signature")) frame.style.setProperty("--signature-width",(image.width || 110) + "px");
    mount.replaceWith(frame);
    surface.classList.add("image-surface");
    surface.dataset.imageChoice = key;
    surface.setAttribute("aria-label",imageLabel(key) + " 설정");
    const viewport = element("span",{className:"image-viewport"},image);
    surface.replaceChildren(viewport);
    frame.append(surface);

    const selected = selection?.id === block.id && selection.image === key;
    if (selected) frame.dataset.imageSelected = "";
    const grip = element("button",{className:"image-grip",type:"button",tabIndex:selected ? 0 : -1},"끌어서 옮기기");
    const resize = element("button",{className:"image-resize",type:"button",tabIndex:selected ? 0 : -1});
    grip.setAttribute("aria-label",imageLabel(key) + " 위치 이동");
    resize.setAttribute("aria-label",imageLabel(key) + " 크기 조절");
    frame.append(grip,resize);
    applyImageLayout(frame,layout);
    enableImageDrag(surface,frame,block,key,false);
    enableImageDrag(grip,frame,block,key,false);
    enableImageDrag(resize,frame,block,key,true);
    surface.addEventListener("dragover",event => {
      if (event.dataTransfer.types.includes("Files")) event.preventDefault();
    });
    surface.addEventListener("drop",event => {
      const file = event.dataTransfer.files[0];
      if (!file) return;
      event.preventDefault();
      openImageSettings(block.id,key);
      replaceImageFile(block,key,file);
    });
    grip.addEventListener("keydown",event => moveImageWithKeys(event,block,key,false));
    resize.addEventListener("keydown",event => moveImageWithKeys(event,block,key,true));
  }
}

function imageFrame(id,key) {
  return [...(viewBlock(id)?.querySelectorAll("[data-image-object]") ?? [])].find(node => node.dataset.imageObject === key);
}

function moveImageWithKeys(event,block,key,resize) {
  const direction = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
  if (!direction) return;
  event.preventDefault();
  const current = imageLayout(block,key);
  const amount = event.shiftKey ? 10 : 2;
  const [x,y] = direction;
  const changes = resize
    ? {scale:limitImageValue(Number((current.scale + (x || -y) * amount / 100).toFixed(2)),.2,3)}
    : {x:limitImageValue(current.x + x * amount,-800,800),y:limitImageValue(current.y + y * amount,-800,800)};
  editNow(() => updateImageLayout(block,key,changes));
  const selector = resize ? ".image-resize" : ".image-grip";
  imageFrame(block.id,key)?.querySelector(selector)?.focus({preventScroll:true});
  openImageSettings(block.id,key,false);
}

function enableImageDrag(handle,frame,block,key,resize) {
  handle.addEventListener("pointerdown",event => {
    if (event.button !== 0) return;
    const layout = imageLayout(block,key);
    const start = frame.getBoundingClientRect();
    const section = frame.closest(".block");
    const region = section.getBoundingClientRect();
    const screenScale = start.width && frame.offsetWidth ? start.width / frame.offsetWidth : 1;
    const {pointerId,clientX,clientY} = event;
    const floating = frame.classList.contains("image-floating");
    let changes;

    function move(next) {
      if (next.pointerId !== pointerId) return;
      const dx = (next.clientX - clientX) / screenScale;
      const dy = (next.clientY - clientY) / screenScale;
      if (!changes && Math.abs(dx) + Math.abs(dy) < 3) return;
      next.preventDefault();
      if (resize && floating) {
        const originalWidth = start.width / screenScale;
        const nextWidth = limitImageValue(originalWidth + dx,24,Math.min(region.width / screenScale,820));
        changes = {width:Math.round(nextWidth / layout.scale),x:Math.round(layout.x + nextWidth - originalWidth)};
      } else if (resize) {
        const width = Math.max(frame.offsetWidth,1);
        changes = {scale:limitImageValue(Number((layout.scale * (start.width / screenScale + 2 * dx) /
          (start.width ? start.width / screenScale : width)).toFixed(2)),.2,3)};
      } else {
        const desiredCenter = start.left + start.width / 2 + dx * screenScale;
        const pageCenter = region.left + region.width / 2;
        const snap = Math.abs(pageCenter - desiredCenter) <= 10 * screenScale;
        changes = {
          x:limitImageValue(Math.round(layout.x + dx + (snap ? (pageCenter - desiredCenter) / screenScale : 0)),-800,800),
          y:limitImageValue(Math.round(layout.y + dy),-800,800)
        };
        section.classList.toggle("image-aligned",snap);
      }
      frame.classList.add("image-moving");
      applyImageLayout(frame,{...layout,...changes});
    }

    function finish(next) {
      if (next.pointerId !== pointerId) return;
      window.removeEventListener("pointermove",move);
      window.removeEventListener("pointerup",finish);
      window.removeEventListener("pointercancel",finish);
      frame.classList.remove("image-moving");
      section.classList.remove("image-aligned");
      if (changes && next.type === "pointerup" && blocks.includes(block)) {
        selection = {id:block.id,image:key};
        editNow(() => updateImageLayout(block,key,changes));
        openImageSettings(block.id,key,false);
      } else {
        applyImageLayout(frame,layout);
      }
    }
    window.addEventListener("pointermove",move,{passive:false});
    window.addEventListener("pointerup",finish);
    window.addEventListener("pointercancel",finish);
  });
}

function imageSettingRange(label,key,min,max,step,unit,layout,preview,save) {
  const output = element("output",{value:layout[key] + unit});
  const field = element("input",{type:"range",min,max,step,value:layout[key]});
  field.setAttribute("aria-label",label);
  field.addEventListener("input",() => {
    const value = Number(field.value);
    output.value = value + unit;
    preview({[key]:value});
  });
  field.addEventListener("change",() => save({[key]:Number(field.value)}));
  return element("label",{className:"image-range"},element("span",{},label,output),field);
}

function openImageSettings(id,key,paint = true) {
  const block = findBlock(id);
  if (!block) return;
  selection = {id,image:key};
  const name = imageLabel(key);
  const layout = imageLayout(block,key);
  const isSignature = key.startsWith("signature");
  const floats = key === "photo" || key.startsWith("image-");
  const signature = isSignature ? parties[Number(key.slice(-1))].signature : null;
  const signatureLabel = isSignature ? parties[Number(key.slice(-1))].name + " 서명 또는 인" : "";
  const frame = imageFrame(id,key);
  clearInspector(name,viewBlock(id)?.dataset.name,"sections");
  showInspectorGuide((floats ? "사진은 본문 위에 놓이며 줄과 페이지 나누기에 영향을 주지 않습니다. " : "") +
    "이미지를 끌어 옮기고, 오른쪽 아래 모서리를 끌어 크기를 바꿀 수 있습니다. 조절한 배치는 인쇄에도 반영됩니다.");
  const preview = patch => {
    const target = imageFrame(id,key);
    if (target) applyImageLayout(target,{...imageLayout(block,key),...patch});
  };
  const save = patch => editNow(() => updateImageLayout(block,key,patch));

  const file = element("input",{type:"file",accept:"image/png,image/webp,image/jpeg,image/svg+xml",hidden:true});
  file.addEventListener("change",() => replaceImageFile(block,key,file.files[0]));
  const actions = element("div",{className:"property-actions"},
    addControl("사진 바꾸기",() => file.click()),
    addControl(key === "logo" ? "비우기" : "사진 삭제",() => {
      imageUploads(block).delete(key);
      editNow(() => {
        if (key === "logo") updateImageLayout(block,key,{hidden:true});
        else if (signature) signature.restore();
        else if (key === "photo") delete block.image;
        else {
          block.insertedImages = block.insertedImages.filter(image => image.id !== key);
          if (block.imageLayouts) delete block.imageLayouts[key];
        }
      });
      if (key.startsWith("image-")) selectBlock(id);
      else openImageSettings(id,key,false);
    },"tool remove",{disabled:key === "logo" ? layout.hidden : !(signature?.url || (key === "photo" ? block.image : sectionImage(block,key)?.src))}));
  if (key === "logo") {
    actions.append(addControl("기본 로고 복원",() => {
      imageUploads(block).delete(key);
      save({source:null,hidden:false});
      openImageSettings(id,key,false);
    },"tool",{disabled:!layout.hidden && !layout.source}));
  }
  if (signature) actions.append(addControl("서명 파일·배경 설정",() => openField(id,signatureLabel)));

  const match = element("div",{className:"image-fit"});
  match.setAttribute("role","group");
  match.setAttribute("aria-label","이미지 맞춤");
  for (const [fit,label] of [["contain","전체 보이기"],["cover","칸에 꽉 채우기"]]) {
    const option = addControl(label,() => {
      save({fit});
      for (const button of match.children) button.setAttribute("aria-pressed",String(button === option));
    });
    option.setAttribute("aria-pressed",String(layout.fit === fit));
    match.append(option);
  }

  const geometry = {...layout,
    width:layout.width ?? Math.max(40,Math.round((frame?.offsetWidth || 150) / layout.scale)),
    marginTop:layout.marginTop ?? 0,
    marginBottom:layout.marginBottom ?? 0};
  const ranges = [
    ["크기","scale",.2,3,.05,"배"],
    ["너비","width",40,820,1,"px"],
    ["가로 위치","x",-800,800,1,"px"],
    ["세로 위치","y",-800,800,1,"px"]
  ];
  if (!floats) {
    ranges.push(["위 여백","marginTop",-80,240,1,"px"],["아래 여백","marginBottom",-80,240,1,"px"]);
  }
  const range = args => imageSettingRange(...args,geometry,preview,save);
  const reset = addControl("제자리로",() => {
    editNow(() => {
      block.imageLayouts ||= {};
      block.imageLayouts[key] = {source:layout.source,hidden:layout.hidden};
    });
    openImageSettings(id,key,false);
  });
  const front = addControl("맨 앞으로",() => {
    const highest = Math.max(0,...blocks.flatMap(block =>
      Object.values(block.imageLayouts || {}).map(image => Number(image.front || 0))));
    save({front:highest + 1});
  });

  inspectorContent.append(
    file,actions,
    element("div",{className:"image-settings"},element("h3",{},"맞춤"),match,
      element("p",{className:"hint"},"전체 보이기는 원본 비율을 유지합니다. 칸에 꽉 채우면 이미지 일부가 잘릴 수 있습니다."),
      range(["확대","zoom",1,3,.05,"배"]),
      element("h3",{},"보이는 위치"),element("p",{className:"hint"},"확대하거나 잘랐을 때 칸 안에서 보여줄 부분을 고릅니다."),
      range(["가로","horizontal",0,100,1,"%"]),range(["세로","vertical",0,100,1,"%"]),
      element("h3",{},"크기 · 위치 · 여백"),...ranges.map(range),
      range(["모서리 둥글게","radius",0,200,1,"px"]),
      element("div",{className:"property-actions"},reset,front,addControl("섹션 설정",() => selectBlock(id)))));
  if (paint) render();
}
