import * as XLSX from 'xlsx';
import { headers } from './model.js';

const optional = new Set([11, 12]);
const column = XLSX.utils.encode_col;

function cellText(cell) {
  if (!cell || cell.t === 'z' || cell.v == null) return '';
  return String(cell.w ?? XLSX.utils.format_cell(cell));
}

function populatedRows(sheet) {
  const rows = new Map();
  for (const [address, cell] of Object.entries(sheet)) {
    if (!/^[A-Z]+[1-9]\d*$/u.test(address)) continue;
    if (!cellText(cell).trim() && !cell.l?.Target && !cell.f) continue;
    const { r, c } = XLSX.utils.decode_cell(address);
    if (!rows.has(r)) rows.set(r, new Map());
    rows.get(r).set(c, cell);
  }
  return rows;
}

function validateHeaders(row) {
  const labels = new Map();
  for (const [index, cell] of [...row].sort(([a], [b]) => a - b)) {
    const label = cellText(cell).trim();
    if (!label) continue;
    if (labels.has(label)) {
      throw new Error(`名单格式不符。第 1 行 ${column(index)} 列表头与 ${column(labels.get(label))} 列重名。`);
    }
    labels.set(label, index);
  }
  for (const [label, index] of labels) {
    if (!headers.includes(label)) throw new Error(`名单格式不符。第 1 行 ${column(index)} 列有非标准表头，请对照标准表头修改。`);
  }
  headers.forEach((label, index) => {
    if (!labels.has(label)) throw new Error(`名单格式不符。第 1 行缺少『${label}』，请在 ${column(index)} 列补回表头。`);
    if (labels.get(label) !== index) {
      throw new Error(`名单格式不符。第 1 行『${label}』应在 ${column(index)} 列，目前在 ${column(labels.get(label))} 列。`);
    }
  });
}

function photoAddress(cell, row) {
  const address = String(cell?.l?.Target ?? cellText(cell)).trim();
  if (!address) throw new Error(`第 ${row} 行『学籍照片』（O 列）不能为空。`);
  try {
    if (!/^https?:\/\/[^\s]+$/iu.test(address)) throw new Error();
    const url = new URL(address);
    if (!url.hostname) throw new Error();
    return address;
  } catch {
    throw new Error(`第 ${row} 行『学籍照片』（O 列）须为有效的 HTTP(S) 地址。`);
  }
}

export function parseRoster(bytes) {
  let workbook;
  try {
    const signature = new Uint8Array(bytes);
    if (signature[0] !== 80 || signature[1] !== 75 || signature[2] !== 3 || signature[3] !== 4) throw new Error();
    workbook = XLSX.read(bytes, { type: 'array', cellText: true, bookFiles: true });
    if (!workbook.keys?.includes('xl/workbook.xml')) throw new Error();
  } catch {
    throw new Error('请选择可正常打开的 .xlsx 文件。');
  }
  let rows;
  for (const name of workbook.SheetNames) {
    rows = populatedRows(workbook.Sheets[name] ?? {});
    if (rows.size) break;
  }
  if (!rows?.size) throw new Error('名单为空，请在第 1 行填写标准表头，从第 2 行起填写学生信息。');
  validateHeaders(rows.get(0) ?? new Map());
  const ids = new Map();
  const students = [];
  for (const [index, row] of [...rows].sort(([a], [b]) => a - b)) {
    const number = index + 1;
    for (const col of row.keys()) {
      if (col >= headers.length) throw new Error(`第 ${number} 行 ${column(col)} 列有额外数据。标准名单到 O 列结束。`);
    }
    if (index === 0) continue;
    const values = headers.slice(0, -1).map((label, col) => {
      const value = cellText(row.get(col));
      if (!value.trim() && !optional.has(col)) throw new Error(`第 ${number} 行『${label}』（${column(col)} 列）不能为空。`);
      return value.trim() ? value : '';
    });
    const id = values[0].trim();
    if (ids.has(id)) throw new Error(`第 ${number} 行『学号』（A 列）与第 ${ids.get(id)} 行重复，请核对。`);
    ids.set(id, number);
    students.push({ id, values, photo: photoAddress(row.get(14), number) });
  }
  if (!students.length) throw new Error('名单只有表头，请从第 2 行起填写学生信息。');
  return students;
}
