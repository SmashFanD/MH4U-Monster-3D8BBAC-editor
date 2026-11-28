const http = require("node:http");
const {
  decodeMonsterBuffer,
  createEditedMonsterBuffer,
  EDITABLE_RECORD_FORMATS,
  EDITABLE_RECORD_FIELD_LABELS,
  OFFSET_RECORD_SECTIONS,
} = require("./3D8BBBAC.js");

const PORT = Number(process.env.PORT || 4173);
const sessions = new Map();

const PAGE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>3D8BBBAC Monster Data Viewer</title>
  <style>
    :root {
      color-scheme: dark;
      font-family: "Segoe UI", sans-serif;
      background: #101419;
      color: #e8edf2;
      font-synthesis: none;
    }
    * { box-sizing: border-box; }
    body { margin: 0; min-width: 320px; }
    header {
      padding: 8px clamp(4px, 1vw, 20px);
      border-bottom: 1px solid #29313a;
      background: #171d24;
    }
    h1 { margin: 0; font-size: 22px; }
    .subtitle { margin-top: 4px; color: #9ba8b5; font-size: 13px; }
    main { padding: 8px clamp(4px, 1vw, 20px) 30px; }
    .toolbar {
      display: flex;
      align-items: end;
      gap: 10px;
      margin: 0 auto 16px;
      max-width: 1800px;
    }
    .picker { display: grid; gap: 5px; flex: 1; min-width: 0; }
    .folder-row { display: flex; gap: 7px; }
    .folder-row select { flex: 1; min-width: 0; }
    .folder-label { color: #8996a3; font-size: 11px; overflow-wrap: anywhere; }
    label { color: #aab6c2; font-size: 12px; font-weight: 600; }
    select, button {
      min-height: 38px;
      border: 1px solid #3b4652;
      border-radius: 6px;
      background: #202832;
      color: #eef3f8;
      font: inherit;
      padding: 6px 10px;
    }
    select:focus, button:focus-visible { outline: 2px solid #63b3ed; outline-offset: 2px; }
    button { cursor: pointer; }
    button:hover { background: #2a3541; }
    #status { min-height: 20px; margin: 0 auto 12px; max-width: 1800px; color: #aab6c2; font-size: 13px; }
    #status.error { color: #ff9a9a; }
    .columns {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-items: start;
      gap: 14px;
      margin: auto;
      max-width: 1800px;
    }
    .panel {
      min-width: 0;
      overflow: hidden;
      border: 1px solid #303a45;
      border-radius: 8px;
      background: #171d24;
    }
    .panel-head { padding: 14px; border-bottom: 1px solid #303a45; }
    .panel-head h2 { margin: 0 0 3px; font-size: 20px; }
    .source { color: #95a2af; font-size: 11px; overflow-wrap: anywhere; }
    .health {
      display: inline-flex;
      align-items: baseline;
      gap: 6px;
      margin-top: 12px;
      padding: 6px 8px;
      border-radius: 6px;
      background: #263c32;
      color: #b6f0ca;
    }
    .health strong { font-size: 13px; }
    .health-input {
      width: 110px;
      border: 1px solid #527564;
      border-radius: 5px;
      padding: 4px 6px;
      background: #111a15;
      color: #d7ffe4;
      font: 600 18px Consolas, monospace;
    }
    .panel-actions { display: flex; gap: 8px; margin-top: 12px; }
    .save-button { border-color: #3b805e; background: #234b36; }
    .save-button:hover { background: #2d6547; }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px;
      padding: 10px 14px;
      border-bottom: 1px solid #303a45;
    }
    .summary-item { color: #9ba8b5; font-size: 11px; }
    .summary-item strong { display: block; margin-top: 3px; color: #e8edf2; font-size: 13px; }
    .section-list { padding: 6px 10px 10px; }
    details { border-bottom: 1px solid #2b333d; }
    details:last-child { border-bottom: 0; }
    summary { padding: 10px 4px; cursor: pointer; font-size: 13px; font-weight: 600; }
    summary:hover { color: #8bc7ff; }
    .section-content { padding: 0 4px 12px; }
    .editable-tag, .readonly-tag {
      margin-left: 8px;
      color: #9ba8b5;
      font-size: 10px;
      font-weight: 400;
    }
    .editable-tag { color: #9ad8b3; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { padding: 6px 7px; border-bottom: 1px solid #2b333d; text-align: left; }
    th { color: #aab6c2; font-weight: 600; }
    td:last-child { font-family: Consolas, monospace; overflow-wrap: anywhere; }
    pre {
      max-height: 360px;
      overflow: auto;
      margin: 0;
      padding: 10px;
      border: 1px solid #2d3742;
      border-radius: 6px;
      background: #11161b;
      color: #d3e2ef;
      font: 11px/1.5 Consolas, monospace;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .health-input:focus, .editor-input:focus { outline: 2px solid #63b3ed; outline-offset: 1px; }
    .edit-hint { margin: 0 0 7px; color: #95a2af; font-size: 11px; }
    .editor-table-wrap { max-width: 100%; overflow-x: auto; margin: 6px 0 10px; }
    table.editor-table { width: max-content; min-width: 100%; font-size: 11px; }
    .editor-table th, .editor-table td { padding: 3px 4px; white-space: nowrap; }
    .editor-table .row-label { color: #aab6c2; font-family: Consolas, monospace; }
    .editor-input {
      width: 72px;
      min-height: 29px;
      border: 1px solid #3b4652;
      border-radius: 4px;
      padding: 3px 5px;
      background: #11161b;
      color: #d3e2ef;
      font: 12px Consolas, monospace;
    }
    .editor-input.byte-input { width: 54px; }
    .empty { color: #8996a3; font-size: 12px; }
    @media (max-width: 850px) {
      .columns { grid-template-columns: minmax(0, 1fr); }
      .toolbar { flex-wrap: wrap; }
      .picker { flex-basis: calc(50% - 34px); }
    }
    @media (max-width: 520px) {
      .toolbar { align-items: stretch; }
      .picker { flex-basis: 100%; }
      #swap { width: 100%; }
    }
  </style>
</head>
<body>
  <header>
    <h1>3D8BBBAC Monster Data Viewer</h1>
    <div class="subtitle">Import a folder for each monster. Its files and relative paths stay in memory for this viewer session; browsers do not expose the absolute folder path. Offsets are read-only and saves download copies.</div>
  </header>
  <main>
    <div class="toolbar">
      <div class="picker">
        <label for="monster-a">Monster 1</label>
        <div class="folder-row">
          <select id="monster-a" disabled><option>Import a folder first</option></select>
          <button id="choose-folder-a" type="button">Choose folder</button>
          <input id="folder-a" type="file" webkitdirectory multiple hidden>
        </div>
        <div id="folder-label-a" class="folder-label">No folder imported</div>
      </div>
      <div class="picker">
        <label for="monster-b">Monster 2</label>
        <div class="folder-row">
          <select id="monster-b" disabled><option>Import a folder first</option></select>
          <button id="choose-folder-b" type="button">Choose folder</button>
          <input id="folder-b" type="file" webkitdirectory multiple hidden>
        </div>
        <div id="folder-label-b" class="folder-label">No folder imported</div>
      </div>
    </div>
    <div id="status" role="status">Loading monster data...</div>
    <div class="columns">
      <section id="panel-a" class="panel" aria-label="Left monster data"></section>
      <section id="panel-b" class="panel" aria-label="Right monster data"></section>
    </div>
  </main>
  <script>
    const statusElement = document.getElementById("status");
    const selects = {
      a: document.getElementById("monster-a"),
      b: document.getElementById("monster-b"),
    };
    const panels = {
      a: document.getElementById("panel-a"),
      b: document.getElementById("panel-b"),
    };
    const folderInputs = {
      a: document.getElementById("folder-a"),
      b: document.getElementById("folder-b"),
    };
    const folderLabels = {
      a: document.getElementById("folder-label-a"),
      b: document.getElementById("folder-label-b"),
    };
    const chooseFolderButtons = {
      a: document.getElementById("choose-folder-a"),
      b: document.getElementById("choose-folder-b"),
    };
    const sessionStorageKey = "3d8bbb-ac-viewer-session";
    let sessionId = sessionStorage.getItem(sessionStorageKey);
    if (!sessionId) {
      sessionId = crypto.randomUUID();
      sessionStorage.setItem(sessionStorageKey, sessionId);
    }
    let importedData = {
      a: { folderName: "", files: {} },
      b: { folderName: "", files: {} },
    };
    let editableRecordFormats = {};
    let editableRecordFieldLabels = {};
    let offsetRecordSections = new Set();
    const drafts = Object.create(null);

    function element(tag, className, text) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    }

    function displayValue(value) {
      if (Array.isArray(value) && value.length && Array.isArray(value[0])) {
        return value.map((row, index) =>
          String(index).padStart(2, "0") + ": " + row.join(", ")
        ).join("\\n");
      }
      if (Array.isArray(value)) return value.join(", ");
      return JSON.stringify(value, null, 2);
    }

    function draftKey(side, fileKey) {
      return side + ":" + fileKey;
    }

    function setDraft(side, fileKey, field, value) {
      const key = draftKey(side, fileKey);
      if (!drafts[key]) drafts[key] = Object.create(null);
      drafts[key][field] = value;
    }

    function cloneData(value) {
      if (Array.isArray(value)) return value.map(cloneData);
      if (value && typeof value === "object") {
        return Object.fromEntries(
          Object.entries(value).map(([key, child]) => [key, cloneData(child)]),
        );
      }
      return value;
    }

    function getAtPath(value, path) {
      return path.reduce((current, key) => current[key], value);
    }

    function setSectionDraft(side, fileKey, section, originalValue, path, rawValue) {
      const key = draftKey(side, fileKey);
      if (!drafts[key]) drafts[key] = Object.create(null);
      if (!Object.prototype.hasOwnProperty.call(drafts[key], section)) {
        drafts[key][section] = cloneData(originalValue);
      }

      let target = drafts[key][section];
      for (const part of path.slice(0, -1)) target = target[part];
      target[path[path.length - 1]] = rawValue === "" ? "" : Number(rawValue);
    }

    function createNumberInput(side, fileKey, section, originalValue, draftValue, path, type, label) {
      const input = element("input", "editor-input" + (type === "uint8" ? " byte-input" : ""));
      input.type = "number";
      input.step = type === "float32" ? "any" : "1";
      if (type !== "float32") {
        input.min = "0";
        input.max = type === "uint8" ? "255" : type === "uint16" ? "65535" : "4294967295";
      }
      const currentValue = getAtPath(draftValue === undefined ? originalValue : draftValue, path);
      input.value = currentValue === null || currentValue === undefined ? "" : String(currentValue);
      input.setAttribute("aria-label", label);
      input.addEventListener("input", () =>
        setSectionDraft(side, fileKey, section, originalValue, path, input.value),
      );
      return input;
    }

    function createEditorTable(container) {
      const wrapper = element("div", "editor-table-wrap");
      const table = element("table", "editor-table");
      wrapper.append(table);
      container.append(wrapper);
      return table;
    }

    function addTableHeader(table, labels) {
      const row = element("tr");
      for (const label of labels) row.append(element("th", "", label));
      table.append(row);
    }

    function appendEditorCell(row, side, fileKey, section, originalValue, draftValue, path, type, label) {
      const cell = element("td");
      cell.append(createNumberInput(side, fileKey, section, originalValue, draftValue, path, type, label));
      row.append(cell);
    }

    function renderByteGrid(container, side, fileKey, section, originalValue, draftValue, bytes, pathPrefix) {
      const table = createEditorTable(container);
      const columns = Math.min(16, bytes.length);
      addTableHeader(table, ["Byte offset", ...Array.from({ length: columns }, (_, index) =>
        index.toString(16).padStart(2, "0").toUpperCase(),
      )]);
      for (let start = 0; start < bytes.length; start += 16) {
        const row = element("tr");
        row.append(element("th", "row-label", "0x" + start.toString(16).padStart(2, "0")));
        for (let index = start; index < Math.min(start + 16, bytes.length); index++) {
          appendEditorCell(
            row, side, fileKey, section, originalValue, draftValue,
            [...pathPrefix, index], "uint8", section + " byte at offset 0x" + index.toString(16),
          );
        }
        table.append(row);
      }
    }

    function renderNamedValues(container, side, fileKey, section, originalValue, draftValue, fields) {
      const table = createEditorTable(container);
      addTableHeader(table, ["Field", "Value"]);
      for (const field of fields) {
        const row = element("tr");
        row.append(element("td", "row-label", field.label));
        appendEditorCell(
          row, side, fileKey, section, originalValue, draftValue,
          field.path, field.type, section + " " + field.label,
        );
        table.append(row);
      }
    }

    function renderDataEditor(container, side, fileKey, section, value, format, draftValue) {
      if (format === "byteRecords") {
        const recordSize = value.length === 0 ? 0 : value[0].length;
        const fieldLabels = editableRecordFieldLabels[section];
        if (Array.isArray(fieldLabels) && fieldLabels.length !== recordSize) {
          throw new Error(section + " has " + recordSize + " values per record but " +
            fieldLabels.length + " field labels.");
        }
        const table = createEditorTable(container);
        addTableHeader(table, [
          "Record",
          ...Array.from({ length: recordSize }, (_, index) =>
            Array.isArray(fieldLabels) ? fieldLabels[index] : "Byte " + (index + 1),
          ),
        ]);
        value.forEach((record, recordIndex) => {
          const row = element("tr");
          row.append(element("th", "row-label", "Record " + String(recordIndex + 1).padStart(2, "0")));
          record.forEach((_, valueIndex) => {
            const valueLabel = Array.isArray(fieldLabels)
              ? fieldLabels[valueIndex]
              : "byte " + (valueIndex + 1);
            appendEditorCell(
              row, side, fileKey, section, value, draftValue,
              [recordIndex, valueIndex], "uint8",
              section + " record " + (recordIndex + 1) + " " + valueLabel,
            );
          });
          table.append(row);
        });
        return;
      }

      if (format === "bytes") {
        renderByteGrid(container, side, fileKey, section, value, draftValue, value, []);
        return;
      }

      if (format === "uint16" || format === "float32") {
        const fieldLabels = editableRecordFieldLabels[section];
        if (format === "uint16" && Array.isArray(fieldLabels)) {
          if (fieldLabels.length !== value.length) {
            throw new Error(section + " has " + value.length + " values but " +
              fieldLabels.length + " field labels.");
          }
          const table = createEditorTable(container);
          addTableHeader(table, ["Field", "Value"]);
          fieldLabels.forEach((fieldLabel, index) => {
            const label = String(index + 1).padStart(2, "0") + ": " + fieldLabel;
            const row = element("tr");
            row.append(element("td", "row-label", label));
            appendEditorCell(
              row, side, fileKey, section, value, draftValue,
              [index], format, section + " " + label,
            );
            table.append(row);
          });
          return;
        }
        if (format === "float32" && Array.isArray(fieldLabels)) {
          if (fieldLabels.length !== value.length) {
            throw new Error(section + " has " + value.length + " values but " +
              fieldLabels.length + " field labels.");
          }
          const table = createEditorTable(container);
          addTableHeader(table, ["Index", "Float value"]);
          fieldLabels.forEach((fieldLabel, index) => {
            const indexLabel = String(index + 1).padStart(2, "0");
            const row = element("tr");
            row.append(element("td", "row-label", fieldLabel
              ? indexLabel + ": " + fieldLabel
              : indexLabel));
            appendEditorCell(
              row, side, fileKey, section, value, draftValue,
              [index], format, fieldLabel
                ? section + " " + fieldLabel + " at index " + (index + 1)
                : section + " value " + (index + 1),
            );
            table.append(row);
          });
          return;
        }
        const table = createEditorTable(container);
        addTableHeader(table, ["Index", format === "uint16" ? "Unsigned 16-bit value" : "Float value"]);
        value.forEach((_, index) => {
          const row = element("tr");
          row.append(element("td", "row-label", String(index + 1).padStart(2, "0")));
          appendEditorCell(
            row, side, fileKey, section, value, draftValue,
            [index], format, section + " value " + (index + 1),
          );
          table.append(row);
        });
        return;
      }

      if (format === "monsterVision") {
        const headings = [
          "Record", "UInt16 A", "UInt16 B",
          "Float 1", "Float 2", "Float 3", "Float 4",
          "UInt16 C", "UInt16 D", "UInt16 E", "UInt16 F",
        ];
        const table = createEditorTable(container);
        addTableHeader(table, headings);
        value.forEach((record, recordIndex) => {
          const row = element("tr");
          row.append(element("th", "row-label", "Record " + String(recordIndex + 1).padStart(2, "0")));
          record.leadingUInt16s.forEach((_, index) =>
            appendEditorCell(
              row, side, fileKey, section, value, draftValue,
              [recordIndex, "leadingUInt16s", index], "uint16",
              section + " record " + (recordIndex + 1) + " leading UInt16 " + (index + 1),
            ),
          );
          record.float32Values.forEach((_, index) =>
            appendEditorCell(
              row, side, fileKey, section, value, draftValue,
              [recordIndex, "float32Values", index], "float32",
              section + " record " + (recordIndex + 1) + " float " + (index + 1),
            ),
          );
          record.trailingUInt16s.forEach((_, index) =>
            appendEditorCell(
              row, side, fileKey, section, value, draftValue,
              [recordIndex, "trailingUInt16s", index], "uint16",
              section + " record " + (recordIndex + 1) + " trailing UInt16 " + (index + 1),
            ),
          );
          table.append(row);
        });
        return;
      }

      if (format === "enrage") {
        const fieldLabels = editableRecordFieldLabels[section] || {};
        const fields = value.leadingUInt16s.map((_, index) => ({
          label: (fieldLabels.leadingUInt16s && fieldLabels.leadingUInt16s[index]) ||
            "Leading UInt16 " + (index + 1),
          path: ["leadingUInt16s", index],
          type: "uint16",
        })).concat(value.remainingFloat32s.map((_, index) => ({
          label: (fieldLabels.remainingFloat32s && fieldLabels.remainingFloat32s[index]) ||
            "Float " + (index + 1),
          path: ["remainingFloat32s", index],
          type: "float32",
        })));
        renderNamedValues(container, side, fileKey, section, value, draftValue, fields);
        return;
      }

      if (format === "captureDying") {
        const fieldLabels = editableRecordFieldLabels[section];
        renderNamedValues(container, side, fileKey, section, value, draftValue, [{
          label: (fieldLabels && fieldLabels.leadingUInt16) || "Leading UInt16",
          path: ["leadingUInt16"],
          type: "uint16",
        }]);
        container.append(element("div", "edit-hint", "Remaining bytes"));
        renderByteGrid(
          container, side, fileKey, section, value, draftValue,
          value.remainingBytes, ["remainingBytes"],
        );
        return;
      }

      throw new Error("No numeric editor is defined for format " + format);
    }

    function addDataSection(container, side, fileKey, title, value, format, draftValue) {
      const details = element("details");
      const summary = element("summary");
      summary.append(document.createTextNode(title));
      const content = element("div", "section-content");
      if (format !== undefined) {
        summary.append(element("span", "editable-tag", " (editable)"));
      } else if (offsetRecordSections.has(title)) {
        summary.append(element("span", "readonly-tag", " (offset data - read only)"));
      }
      details.append(summary, content);
      if (format !== undefined) {
        const hints = {
          byteRecords: "Each row is a record; cells are byte values.",
          bytes: "Byte values are grouped into 16-byte rows by offset.",
          uint16: "Unsigned 16-bit integer values.",
          float32: "32-bit floating-point values.",
          monsterVision: "Each row is a record with its integer and float fields labeled.",
          enrage: "Leading values are unsigned 16-bit integers; remaining values are floats.",
          captureDying: "The leading value is an unsigned 16-bit integer; remaining values are bytes.",
        };
        content.append(element("div", "edit-hint", hints[format] || "Edit the labeled values, then save an edited copy."));
        renderDataEditor(content, side, fileKey, title, value, format, draftValue);
      } else if (value === null) {
        content.append(element("div", "empty", "No data in this file."));
      } else {
        const pre = element("pre");
        pre.textContent = displayValue(value);
        content.append(pre);
      }
      container.append(details);
    }

    function addPointerTable(container, pointers) {
      const details = element("details");
      details.open = true;
      details.append(element("summary", "", "Section pointers"));
      const content = element("div", "section-content");
      const table = element("table");
      const head = element("tr");
      head.append(element("th", "", "Section"), element("th", "", "File offset"));
      table.append(head);
      for (const [name, offset] of Object.entries(pointers)) {
        const row = element("tr");
        row.append(element("td", "", name));
        row.append(element("td", "", offset === null ? "None" : "0x" + offset.toString(16).padStart(4, "0")));
        table.append(row);
      }
      content.append(table);
      details.append(content);
      container.append(details);
    }

    function normalizeEditorValue(value, label) {
      if (Array.isArray(value)) {
        return value.map((child, index) => normalizeEditorValue(child, label + "[" + index + "]"));
      }
      if (value && typeof value === "object") {
        return Object.fromEntries(
          Object.entries(value).map(([key, child]) => [
            key,
            normalizeEditorValue(child, label + "." + key),
          ]),
        );
      }
      if (typeof value === "string") {
        if (value.trim() === "") throw new Error(label + " cannot be empty.");
        const number = Number(value);
        if (!Number.isFinite(number)) throw new Error(label + " must be a finite number.");
        return number;
      }
      return value;
    }

    async function savePanel(side, fileKey, button) {
      const file = importedData[side].files[fileKey];
      const currentDraft = drafts[draftKey(side, fileKey)] || {};
      const edits = {};
      try {
        for (const [name, value] of Object.entries(currentDraft)) {
          if (name === "health") {
            if (value.trim() === "") throw new Error("Health must have a value.");
            edits.health = Number(value);
          } else {
            edits[name] = normalizeEditorValue(value, name);
          }
        }

        if (Object.keys(edits).length === 0) {
          statusElement.className = "";
          statusElement.textContent = "No edits to save for " + file.id + ".";
          return;
        }

        button.disabled = true;
        const response = await fetch("/api/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: sessionId,
            side: side,
            fileKey: fileKey,
            edits: edits,
          }),
        });
        if (!response.ok) {
          const result = await response.json();
          throw new Error(result.error || "Save failed with status " + response.status);
        }

        const downloadUrl = URL.createObjectURL(await response.blob());
        const link = element("a");
        link.href = downloadUrl;
        link.download = file.id + ".3D8BBBAC";
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
        statusElement.className = "";
        statusElement.textContent = "Downloaded an edited copy of " + file.id + ". Imported files remain unchanged.";
      } catch (error) {
        statusElement.className = "error";
        statusElement.textContent = "Could not save the selected monster: " + error.message;
      } finally {
        button.disabled = false;
      }
    }

    function renderPanel(side) {
      const panel = panels[side];
      const fileKey = selects[side].value;
      const monster = importedData[side].files[fileKey];
      if (!monster) {
        panel.replaceChildren(element("div", "empty", "Import a folder to choose a monster file."));
        return;
      }

      const draft = drafts[draftKey(side, fileKey)] || {};
      panel.replaceChildren();
      const head = element("div", "panel-head");
      head.append(element("h2", "", monster.id));
      head.append(element("div", "source", monster.source));
      const health = element("div", "health");
      const healthInput = element("input", "health-input");
      healthInput.type = "number";
      healthInput.min = "0";
      healthInput.max = "4294967295";
      healthInput.step = "1";
      healthInput.value = draft.health === undefined ? String(monster.header.health) : draft.health;
      healthInput.setAttribute("aria-label", "Health for " + monster.id);
      healthInput.addEventListener("input", () =>
        setDraft(side, fileKey, "health", healthInput.value),
      );
      health.append(element("span", "", "Health"), healthInput);
      head.append(health);

      const actions = element("div", "panel-actions");
      const saveButton = element("button", "save-button", "Save edited copy");
      saveButton.type = "button";
      saveButton.addEventListener("click", () => savePanel(side, fileKey, saveButton));
      actions.append(saveButton);
      head.append(actions);
      panel.append(head);

      const summary = element("div", "summary-grid");
      const summaryValues = [
        ["Version", monster.header.version],
        ["File size", monster.fileSize + " bytes"],
        ["Header metadata", monster.header.metadata.join(", ")],
        ["Decoded sections", Object.values(monster.records).filter(value => value !== null).length],
      ];
      for (const [label, value] of summaryValues) {
        const item = element("div", "summary-item", label);
        item.append(element("strong", "", String(value)));
        summary.append(item);
      }
      panel.append(summary);

      const sections = element("div", "section-list");
      addPointerTable(sections, monster.pointers);
      for (const [name, value] of Object.entries(monster.records)) {
        if (value !== null) {
          addDataSection(
            sections,
            side,
            fileKey,
            name,
            value,
            editableRecordFormats[name],
            draft[name],
          );
        }
      }
      panel.append(sections);
    }

    function populateSide(side, selectedFileKey) {
      const select = selects[side];
      const slot = importedData[side];
      const entries = Object.entries(slot.files).sort((left, right) =>
        Number(left[1].id.slice(2)) - Number(right[1].id.slice(2)) ||
        left[0].localeCompare(right[0]),
      );
      select.replaceChildren();
      for (const [fileKey, monster] of entries) {
        const option = element("option", "", monster.id + " | " + fileKey);
        option.value = fileKey;
        select.append(option);
      }
      select.disabled = entries.length === 0;
      if (entries.length > 0) {
        select.value = entries.some(([fileKey]) => fileKey === selectedFileKey)
          ? selectedFileKey
          : entries[0][0];
      } else {
        const option = element("option", "", "Import a folder first");
        option.value = "";
        select.append(option);
      }
      folderLabels[side].textContent = slot.folderName
        ? slot.folderName + " (" + entries.length + " monster files)"
        : "No folder imported";
      renderPanel(side);
    }

    async function loadImportedData() {
      const response = await fetch(
        "/api/imported?sessionId=" + encodeURIComponent(sessionId),
      );
      if (!response.ok) {
        throw new Error("Import-session request failed with status " + response.status);
      }
      importedData = await response.json();
      populateSide("a", selects.a.value);
      populateSide("b", selects.b.value);
    }

    async function importFolder(side, fileList) {
      try {
        const files = Array.from(fileList)
          .filter((file) => /^em\\d{3}\\.3d8bbbac$/i.test(file.name))
          .sort((left, right) =>
            left.webkitRelativePath.localeCompare(right.webkitRelativePath),
          );
        if (files.length === 0) {
          throw new Error("The selected folder has no em###.3D8BBBAC files.");
        }

        const folderName = (files[0].webkitRelativePath || files[0].name).split("/")[0];
        const initResponse = await fetch("/api/import-folder", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: sessionId,
            side: side,
            folderName: folderName,
          }),
        });
        if (!initResponse.ok) {
          const result = await initResponse.json();
          throw new Error(result.error || "Could not prepare the folder import.");
        }

        for (const key of Object.keys(drafts)) {
          if (key.startsWith(side + ":")) delete drafts[key];
        }
        importedData[side] = { folderName: folderName, files: {} };
        populateSide(side, "");

        const batchSize = 6;
        for (let start = 0; start < files.length; start += batchSize) {
          const batch = files.slice(start, start + batchSize);
          await Promise.all(batch.map(async (file) => {
            const relativePath = file.webkitRelativePath || file.name;
            const query = new URLSearchParams({
              sessionId: sessionId,
              side: side,
              relativePath: relativePath,
            });
            const response = await fetch("/api/import-file?" + query.toString(), {
              method: "POST",
              headers: { "Content-Type": "application/octet-stream" },
              body: await file.arrayBuffer(),
            });
            if (!response.ok) {
              const result = await response.json();
              throw new Error(relativePath + ": " + (result.error || "Import failed."));
            }
          }));
          statusElement.textContent =
            "Importing " + folderName + " for Monster " + (side === "a" ? "1" : "2") +
            ": " + Math.min(start + batchSize, files.length) + " of " + files.length + " files.";
        }

        await loadImportedData();
        statusElement.className = "";
        statusElement.textContent =
          "Imported " + files.length + " monster files from " + folderName +
          " for Monster " + (side === "a" ? "1" : "2") + ".";
      } catch (error) {
        statusElement.className = "error";
        statusElement.textContent = "Could not import folder: " + error.message;
      }
    }

    async function initialize() {
      try {
        const [schemaResponse, importedResponse] = await Promise.all([
          fetch("/api/schema"),
          fetch("/api/imported?sessionId=" + encodeURIComponent(sessionId)),
        ]);
        if (!schemaResponse.ok) {
          throw new Error("Schema request failed with status " + schemaResponse.status);
        }
        if (!importedResponse.ok) {
          throw new Error("Import-session request failed with status " + importedResponse.status);
        }
        const schema = await schemaResponse.json();
        editableRecordFormats = schema.editableRecordFormats;
        editableRecordFieldLabels = schema.editableRecordFieldLabels;
        offsetRecordSections = new Set(schema.offsetRecordSections);
        importedData = await importedResponse.json();
        populateSide("a", "");
        populateSide("b", "");
        statusElement.textContent =
          "Choose a folder for each monster. Imported data stays in memory during this session.";
      } catch (error) {
        statusElement.className = "error";
        statusElement.textContent = "Could not initialize imports: " + error.message;
      }
    }

    for (const side of ["a", "b"]) {
      selects[side].addEventListener("change", () => renderPanel(side));
      chooseFolderButtons[side].addEventListener("click", () => folderInputs[side].click());
      folderInputs[side].addEventListener("change", () => {
        const files = Array.from(folderInputs[side].files);
        folderInputs[side].value = "";
        importFolder(side, files);
      });
    }

    initialize();
  </script>
</body>
</html>`;

function send(response, statusCode, contentType, body) {
  response.writeHead(statusCode, {
    "Content-Type": contentType,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(body);
}

function sendJson(response, statusCode, body) {
  send(response, statusCode, "application/json; charset=utf-8", JSON.stringify(body));
}

function requestError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function readJsonBody(request) {
  const maxBytes = 1024 * 1024;
  return new Promise((resolve, reject) => {
    const chunks = [];
    let receivedBytes = 0;
    let tooLarge = false;

    request.on("data", (chunk) => {
      receivedBytes += chunk.length;
      if (receivedBytes > maxBytes) {
        tooLarge = true;
        chunks.length = 0;
      } else if (!tooLarge) {
        chunks.push(chunk);
      }
    });

    request.on("end", () => {
      if (tooLarge) {
        reject(requestError("Request body exceeds 1 MiB.", 413));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(requestError("Request body must contain valid JSON.", 400));
      }
    });

    request.on("error", reject);
  });
}

function readBinaryBody(request) {
  const maxBytes = 16 * 1024 * 1024;
  return new Promise((resolve, reject) => {
    const chunks = [];
    let receivedBytes = 0;
    let tooLarge = false;

    request.on("data", (chunk) => {
      receivedBytes += chunk.length;
      if (receivedBytes > maxBytes) {
        tooLarge = true;
        chunks.length = 0;
      } else if (!tooLarge) {
        chunks.push(chunk);
      }
    });

    request.on("end", () => {
      if (tooLarge) {
        reject(requestError("Monster file exceeds 16 MiB.", 413));
        return;
      }
      resolve(Buffer.concat(chunks));
    });

    request.on("error", reject);
  });
}

function getSession(sessionId) {
  if (
    typeof sessionId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sessionId)
  ) {
    throw requestError("Invalid viewer session ID.", 400);
  }
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, {
      a: { folderName: "", files: new Map(), totalBytes: 0 },
      b: { folderName: "", files: new Map(), totalBytes: 0 },
    });
  }
  return sessions.get(sessionId);
}

function getSide(value) {
  if (value !== "a" && value !== "b") {
    throw requestError("Side must be 'a' or 'b'.", 400);
  }
  return value;
}

function serializeSession(session) {
  return Object.fromEntries(
    ["a", "b"].map((side) => {
      const slot = session[side];
      return [
        side,
        {
          folderName: slot.folderName,
          files: Object.fromEntries(
            Array.from(slot.files, ([fileKey, file]) => [fileKey, file.decoded]),
          ),
        },
      ];
    }),
  );
}

if (require.main === module) {
  if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    throw new RangeError(`PORT must be an integer from 1 to 65535; received "${process.env.PORT}"`);
  }

  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    const pathname = url.pathname;
    const postRoutes = new Set([
      "/api/import-folder",
      "/api/import-file",
      "/api/save",
    ]);

    if (request.method !== (postRoutes.has(pathname) ? "POST" : "GET")) {
      response.setHeader("Allow", postRoutes.has(pathname) ? "POST" : "GET");
      send(response, 405, "text/plain; charset=utf-8", "Method not allowed");
      return;
    }

    if (pathname === "/api/import-folder") {
      try {
        const contentType = (request.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
        if (contentType !== "application/json") {
          throw requestError("Content-Type must be application/json.", 415);
        }
        const body = await readJsonBody(request);
        if (!body || typeof body !== "object" || Array.isArray(body)) {
          throw requestError("Request body must be an object.", 400);
        }
        const side = getSide(body.side);
        const session = getSession(body.sessionId);
        if (typeof body.folderName !== "string" || body.folderName.length === 0 || body.folderName.length > 256) {
          throw requestError("Folder name must contain 1 to 256 characters.", 400);
        }
        session[side] = {
          folderName: body.folderName,
          files: new Map(),
          totalBytes: 0,
        };
        sendJson(response, 200, { ok: true });
      } catch (error) {
        const statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 500;
        if (statusCode >= 500) console.error("Could not begin folder import:", error);
        sendJson(response, statusCode, {
          error: statusCode >= 500 ? "Could not begin folder import." : error.message,
        });
      }
      return;
    }

    if (pathname === "/api/import-file" && request.method === "POST") {
      try {
        const contentType = (request.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
        if (contentType !== "application/octet-stream") {
          throw requestError("Content-Type must be application/octet-stream.", 415);
        }
        const side = getSide(url.searchParams.get("side"));
        const session = getSession(url.searchParams.get("sessionId"));
        const relativePath = url.searchParams.get("relativePath");
        if (typeof relativePath !== "string" || relativePath.length === 0 || relativePath.length > 2048) {
          throw requestError("Relative file path must contain 1 to 2048 characters.", 400);
        }
        const fileName = relativePath.split(/[\\/]/).pop();
        const idMatch = fileName.match(/^(em\d{3})\.3d8bbbac$/i);
        if (!idMatch) {
          throw requestError("Only em###.3D8BBBAC files can be imported.", 400);
        }
        const slot = session[side];
        if (!slot.folderName) {
          throw requestError("Choose a folder for this monster before importing files.", 400);
        }
        const fileBuffer = await readBinaryBody(request);
        let decoded;
        try {
          decoded = decodeMonsterBuffer(fileBuffer, relativePath);
        } catch (error) {
          throw requestError("Invalid 3D8BBBAC file: " + error.message, 400);
        }
        const previous = slot.files.get(relativePath);
        const updatedBytes = slot.totalBytes - (previous ? previous.buffer.length : 0) + fileBuffer.length;
        if (slot.files.size >= 500 && !previous) {
          throw requestError("A folder can contain at most 500 monster files.", 413);
        }
        if (updatedBytes > 64 * 1024 * 1024) {
          throw requestError("A folder import cannot exceed 64 MiB.", 413);
        }
        decoded.id = idMatch[1];
        slot.files.set(relativePath, {
          id: decoded.id,
          buffer: fileBuffer,
          decoded,
        });
        slot.totalBytes = updatedBytes;
        sendJson(response, 200, { id: decoded.id, relativePath: relativePath });
      } catch (error) {
        const statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 500;
        if (statusCode >= 500) console.error("Could not import monster file:", error);
        sendJson(response, statusCode, {
          error: statusCode >= 500 ? "Could not import monster file." : error.message,
        });
      }
      return;
    }

    if (pathname === "/api/save" && request.method === "POST") {
      try {
        const contentType = (request.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
        if (contentType !== "application/json") {
          throw requestError("Content-Type must be application/json.", 415);
        }
        const body = await readJsonBody(request);
        if (!body || typeof body !== "object" || Array.isArray(body)) {
          throw requestError("Request body must be an object.", 400);
        }
        const side = getSide(body.side);
        const session = getSession(body.sessionId);
        if (typeof body.fileKey !== "string") {
          throw requestError("A selected imported file is required.", 400);
        }
        const file = session[side].files.get(body.fileKey);
        if (!file) {
          throw requestError("The selected file is no longer imported in this session.", 404);
        }
        const editedFile = createEditedMonsterBuffer(file.buffer, body.edits);
        response.writeHead(200, {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="${file.id}.3D8BBBAC"`,
          "Content-Length": editedFile.length,
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        });
        response.end(editedFile);
      } catch (error) {
        const statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 500;
        if (statusCode >= 500) console.error("Could not create edited monster copy:", error);
        sendJson(response, statusCode, {
          error: statusCode >= 500 ? "Could not create edited monster copy." : error.message,
        });
      }
      return;
    }

    if (pathname === "/") {
      send(response, 200, "text/html; charset=utf-8", PAGE);
    } else if (pathname === "/api/schema") {
      sendJson(response, 200, {
        editableRecordFormats: EDITABLE_RECORD_FORMATS,
        editableRecordFieldLabels: EDITABLE_RECORD_FIELD_LABELS,
        offsetRecordSections: OFFSET_RECORD_SECTIONS,
      });
    } else if (pathname === "/api/imported") {
      try {
        const session = getSession(url.searchParams.get("sessionId"));
        sendJson(response, 200, serializeSession(session));
      } catch (error) {
        const statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 500;
        sendJson(response, statusCode, {
          error: statusCode >= 500 ? "Could not load imported data." : error.message,
        });
      }
    } else {
      send(response, 404, "text/plain; charset=utf-8", "Not found");
    }
  });

  server.on("error", (error) => {
    if (error.code === "EADDRINUSE" && process.env.PORT === undefined && PORT !== 0) {
      console.warn("Port " + PORT + " is busy; choosing an available local port.");
      server.listen(0, "127.0.0.1");
      return;
    }
    console.error("Viewer server error:", error.message);
    process.exitCode = 1;
  });

  server.on("listening", () => {
    const address = server.address();
    console.log("Monster data viewer: http://127.0.0.1:" + address.port + "/");
    console.log("Press Ctrl+C to stop the viewer.");
  });

  server.listen(PORT, "127.0.0.1");
}
