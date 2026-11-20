"use strict";

function editableGrid(block) {
  if (block.grid) return block.grid;
  const legacy = block.rows || [["항목","내용"],["",""]];
  const columns = Math.max(1,...legacy.map(row => row.length));
  return {
    rows:legacy.map((row,r) => Array.from({length:columns},(_,c) => ({
      text:row[c] ?? "",format:{...block.textStyle?.["cell:" + r + ":" + c]}
    }))),
    merges:[]
  };
}

function covers(range,r,c) { return r >= range.r0 && r <= range.r1 && c >= range.c0 && c <= range.c1; }

function editableTable(block) {
  const grid = editableGrid(block);
  const body = element("tbody");
  for (const [r,row] of grid.rows.entries()) {
    const tr = element("tr");
    for (const [c,entry] of row.entries()) {
      const merge = grid.merges.find(span => covers(span,r,c));
      if (merge && (r !== merge.r0 || c !== merge.c0)) continue;
      const cell = element(r === 0 ? "th" : "td");
      cell.dataset.gridColumn = c;
      if (merge) {
        cell.rowSpan = merge.r1 - merge.r0 + 1;
        cell.colSpan = merge.c1 - merge.c0 + 1;
      }
      if (r === 0) cell.scope = "col";
      const key = r + ":" + c;
      const button = element("button",{type:"button",className:"grid-value text-hit"},entry.text || "입력");
      button.dataset.cell = key;
      button.setAttribute("aria-label",(r + 1) + "행 " + (c + 1) + "열 내용 편집");
      button.classList.toggle("field-selected",selection?.id === block.id && selection.cell === key);
      cell.append(button);
      if (!entry.text) cell.dataset.gridEmpty = "";
      tr.append(cell);
    }
    body.append(tr);
  }
  return element("table",{className:"wage-table free-grid"},body);
}

function defaultWidths(block,count) {
  return block.type === "4" ? [24,20,56] : Array.from({length:count},() => 100 / count);
}
function columnWidths(block,count) {
  const stored = block.tableDesign?.widths;
  if (!stored || stored.length !== count) return defaultWidths(block,count);
  const sum = stored.reduce((total,width) => total+width,0);
  return stored.map(width => 100 * width / sum);
}

function applyGridFormatting(cell,format) {
  const {background,color,align,vertical,size,weight,bold,font} = format || {};
  if (background) cell.style.backgroundColor = background;
  if (color) {
    cell.style.color = color;
    cell.style.setProperty("--grid-ink",color);
  }
  if (align) cell.style.textAlign = align;
  if (vertical) cell.style.verticalAlign = vertical;
  if (size) cell.style.fontSize = size + "px";
  if (weight || bold) {
    cell.style.fontWeight = weight || "700";
    cell.style.setProperty("--grid-weight",weight || "700");
  }
  if (font) cell.dataset.font = font;
}

function decorateTable(block,node) {
  const table = node.querySelector("table");
  if (!table || table.matches(".freelance-parties,.resign-profile-table,.evaluation-table")) return;
  const grid = block.type === "table" ? editableGrid(block) : null;
  const design = block.tableDesign || {};
  const count = grid ? grid.rows[0].length : table.rows[0].cells.length;
  const widths = columnWidths(block,count);
  table.classList.add("contract-grid");
  table.querySelector("colgroup")?.remove();
  const cols = widths.map(width => {
    const col = element("col");
    col.style.width = width + "%";
    return col;
  });
  table.prepend(element("colgroup",{},...cols));
  if (design.padding != null) {
    table.dataset.gridPadding = "";
    table.style.setProperty("--grid-padding",design.padding + "px");
  }

  for (const [r,row] of Array.from(table.rows).entries()) {
    const key = block.type === "4" ? row.cells[0].textContent.trim() : String(r);
    if (design.heights?.[key] != null) row.style.setProperty("--grid-height",design.heights[key] + "px");
    for (const [index,cell] of Array.from(row.cells).entries()) {
      const c = grid ? Number(cell.dataset.gridColumn) : index;
      applyGridFormatting(cell,grid ? grid.rows[r][c].format : design.cells?.[key + ":" + c]);
    }
  }
}

function editTableCell(id,key) {
  const block = findBlock(id);
  const [r,c] = key.split(":").map(Number);
  const cell = editableGrid(block).rows[r]?.[c];
  if (!cell) return;
  selection = {id,cell:key};
  clearInspector("표 셀 내용",viewBlock(id)?.dataset.name,"sections");
  showInspectorGuide("내용을 고친 뒤 작성 완료를 누르면 선택한 셀에 반영됩니다.");
  const input = element("textarea",{rows:3,value:cell.text});
  const save = addControl("작성 완료",() => {
    editNow(() => {
      block.grid ||= editableGrid(block);
      block.grid.rows[r][c].text = input.value;
    });
    note("표에 반영했습니다.");
  });
  inspectorContent.append(labeled("선택한 셀",input),save);
  render();
  input.focus({preventScroll:true});
}
