const fs = require("node:fs");
const path = require("node:path");

const POINTER_FIELDS = [
  ["partBreakValues", 0x14],
  ["tailCut", 0x18],
  ["normalHitzones", 0x1c],
  ["secondaryHitzones", 0x20],
  ["monsterVision", 0x24],
  ["unknown28", 0x28],
  ["unknown2c", 0x2c],
  ["stamina", 0x30],
  ["staminaTrapsFlash", 0x34],
  ["enrage", 0x38],
  ["unknown3c", 0x3c],
  ["staminaRelated", 0x40],
  ["poison", 0x44],
  ["sleep", 0x48],
  ["paralysis", 0x4c],
  ["stun", 0x50],
  ["fatigue", 0x54],
  ["jump", 0x58],
  ["mount", 0x5c],
  ["captureDying", 0x60],
  ["explosion", 0x64],
  ["unknown68", 0x68],
  ["attackDataOffsets", 0x6c],
  ["attackData", 0x70],
  ["mountingData", 0x74],
  ["hunterPosition", 0x78],
  ["unknown7c", 0x7c],
  ["apexFrenzy", 0x80],
  ["unknown84", 0x84],
  ["secondRageMode", 0x88],
];

const COMMON_STATUS_FIELD_LABELS = [
  "Base",
  "TimerForDecrease",
  "Decrease",
  "Duration",
  "Scaling",
  "Max",
];

const HITZONE_FIELD_LABELS = [
  "Cut",
  "Impact",
  "Shot",
  "Fire",
  "Water",
  "Ice",
  "Thunder",
  "Dragon",
  "Stun",
  "Fatigue",
];

const RAGE_FIELD_LABELS = {
  leadingUInt16s: ["DamageForTrigger", "TimerEnd"],
  remainingFloat32s: ["SpeedMultiplier", "DamageMultiplier", "DefenseMultiplier"],
};

const APEX_FRENZY_FIELD_LABELS = [
  null, null, null, null, null, null, null, "SpeedMultiplier", null, "SpeedMultiplier",
];

const KNOWN_RECORD_SECTIONS = {
  partBreakValues: { format: "byteRecords", count: 8, size: 10, byteLength: 80 },
  tailCut: { format: "bytes", byteLength: 4 },
  normalHitzones: {
    format: "byteRecords", count: 8, size: 10, byteLength: 80,
    fieldLabels: HITZONE_FIELD_LABELS,
  },
  secondaryHitzones: {
    format: "byteRecords", count: 8, size: 10, byteLength: 80,
    fieldLabels: HITZONE_FIELD_LABELS,
  },
  monsterVision: { format: "monsterVision", size: 28 },
  unknown28: { format: "float32" },
  unknown2c: { format: "float32" },
  stamina: { format: "uint32", byteLength: 8 },
  staminaTrapsFlash: { format: "uint32", byteLength: 12 },
  enrage: { format: "enrage", byteLength: 56, fieldLabels: RAGE_FIELD_LABELS },
  secondRageMode: { format: "enrage", byteLength: 56, fieldLabels: RAGE_FIELD_LABELS },
  unknown3c: { format: "float32", byteLength: 4 },
  staminaRelated: { format: "uint32", byteLength: 12 },
  poison: {
    format: "uint16",
    byteLength: 16,
    fieldLabels: [...COMMON_STATUS_FIELD_LABELS, "Damage", "TimerForDamage"],
  },
  sleep: { format: "uint16", byteLength: 12, fieldLabels: COMMON_STATUS_FIELD_LABELS },
  paralysis: { format: "uint16", byteLength: 12, fieldLabels: COMMON_STATUS_FIELD_LABELS },
  stun: { format: "uint16", byteLength: 12, fieldLabels: COMMON_STATUS_FIELD_LABELS },
  fatigue: { format: "uint16", byteLength: 12, fieldLabels: COMMON_STATUS_FIELD_LABELS },
  jump: { format: "uint16", byteLength: 12, fieldLabels: COMMON_STATUS_FIELD_LABELS },
  mount: { format: "uint16", byteLength: 12, fieldLabels: COMMON_STATUS_FIELD_LABELS },
  captureDying: {
    format: "captureDying",
    byteLength: 12,
    fieldLabels: { leadingUInt16: "BlastDmg (UInt16)" },
  },
  explosion: { format: "bytes", byteLength: 176 },
  unknown68: { format: "uint32", byteLength: 16 },
  attackDataOffsets: { format: "uint32" },
  mountingData: { format: "byteRecords", size: 24 },
  hunterPosition: { format: "bytes", byteLength: 72 },
  apexFrenzy: {
    format: "float32",
    byteLength: 40,
    preserveNaN: true,
    fieldLabels: APEX_FRENZY_FIELD_LABELS,
  },
};

const OFFSET_RECORD_SECTIONS = new Set([
  "stamina",
  "staminaTrapsFlash",
  "staminaRelated",
  "unknown68",
  "attackDataOffsets",
]);

const EDITABLE_RECORD_FORMATS = Object.fromEntries(
  Object.entries(KNOWN_RECORD_SECTIONS)
    .filter(([name]) => !OFFSET_RECORD_SECTIONS.has(name))
    .map(([name, definition]) => [name, definition.format]),
);

const EDITABLE_RECORD_FIELD_LABELS = Object.fromEntries(
  Object.entries(KNOWN_RECORD_SECTIONS)
    .filter(([name, definition]) =>
      !OFFSET_RECORD_SECTIONS.has(name) && definition.fieldLabels !== undefined,
    )
    .map(([name, definition]) => [name, definition.fieldLabels]),
);

function assertRange(buffer, offset, length, label) {
  if (offset < 0 || length < 0 || offset + length > buffer.length) {
    throw new RangeError(
      `${label} at 0x${offset.toString(16)} exceeds file size 0x${buffer.length.toString(16)}`,
    );
  }
}

function getSectionLength(buffer, pointers, name) {
  const offset = pointers[name];
  const followingOffsets = Object.values(pointers)
    .filter((target) => target !== null && target > offset)
  const nextOffset = followingOffsets.length
    ? Math.min(...followingOffsets)
    : buffer.length;
  const definition = KNOWN_RECORD_SECTIONS[name];
  if (definition && definition.byteLength !== undefined) {
    if (offset + definition.byteLength > nextOffset) {
      throw new RangeError(`${name} section overlaps the next section`);
    }
    return definition.byteLength;
  }
  return nextOffset - offset;
}

function decodeKnownSection(buffer, offset, length, definition, label) {
  if (definition.byteLength !== undefined && length !== definition.byteLength) {
    throw new RangeError(
      `${label} has length ${length}; expected ${definition.byteLength}`,
    );
  }

  if (definition.format === "byteRecords") {
    if (length % definition.size !== 0) {
      throw new RangeError(
        `${label} length ${length} is not divisible by record size ${definition.size}`,
      );
    }
    const count = definition.count === undefined ? length / definition.size : definition.count;
    if (count * definition.size !== length) {
      throw new RangeError(`${label} has an unexpected record count`);
    }
    assertRange(buffer, offset, length, label);
    return Array.from({ length: count }, (_, recordIndex) =>
      Array.from(
        buffer.subarray(
          offset + recordIndex * definition.size,
          offset + (recordIndex + 1) * definition.size,
        ),
      ),
    );
  }

  if (definition.format === "monsterVision") {
    if (length % definition.size !== 0) {
      throw new RangeError(`${label} length ${length} is not divisible by record size ${definition.size}`);
    }
    assertRange(buffer, offset, length, label);
    const count = length / definition.size;
    return Array.from({ length: count }, (_, index) => {
      const recordOffset = offset + index * definition.size;
      return {
        leadingUInt16s: [
          buffer.readUInt16LE(recordOffset),
          buffer.readUInt16LE(recordOffset + 2),
        ],
        float32Values: Array.from({ length: 4 }, (_, valueIndex) =>
          buffer.readFloatLE(recordOffset + 4 + valueIndex * 4),
        ),
        trailingUInt16s: Array.from({ length: 4 }, (_, valueIndex) =>
          buffer.readUInt16LE(recordOffset + 20 + valueIndex * 2),
        ),
      };
    });
  }

  if (definition.format === "bytes") {
    assertRange(buffer, offset, length, label);
    return Array.from(buffer.subarray(offset, offset + length));
  }

  if (
    definition.format === "uint16" ||
    definition.format === "uint32" ||
    definition.format === "float32"
  ) {
    const width = definition.format === "uint16" ? 2 : 4;
    if (length % width !== 0) {
      throw new RangeError(`${label} length ${length} is not divisible by value size ${width}`);
    }
    assertRange(buffer, offset, length, label);
    const readValue =
      definition.format === "uint16"
        ? (position) => buffer.readUInt16LE(position)
        : definition.format === "uint32"
          ? (position) => buffer.readUInt32LE(position)
          : (position) => buffer.readFloatLE(position);
    return Array.from({ length: length / width }, (_, index) => readValue(offset + index * width));
  }

  if (definition.format === "enrage") {
    assertRange(buffer, offset, length, label);
    return {
      leadingUInt16s: [buffer.readUInt16LE(offset), buffer.readUInt16LE(offset + 2)],
      remainingFloat32s: Array.from({ length: (length - 4) / 4 }, (_, index) =>
        buffer.readFloatLE(offset + 4 + index * 4),
      ),
    };
  }

  if (definition.format === "captureDying") {
    assertRange(buffer, offset, length, label);
    return {
      leadingUInt16: buffer.readUInt16LE(offset),
      remainingBytes: Array.from(buffer.subarray(offset + 2, offset + length)),
    };
  }

  throw new Error(`Unsupported section format "${definition.format}" for ${label}`);
}

function decodeMonsterBuffer(buffer, source = "imported data") {
  if (!Buffer.isBuffer(buffer)) {
    throw new TypeError("Monster data must be provided as a Buffer");
  }
  assertRange(buffer, 0, 0x8c, "Header");

  if (buffer.toString("ascii", 0, 3) !== "etd" || buffer[3] !== 0) {
    throw new Error(`${source} has an unexpected 3D8BBBAC magic value`);
  }

  const pointers = Object.fromEntries(
    POINTER_FIELDS.map(([name, fieldOffset]) => {
      const target = buffer.readUInt32LE(fieldOffset);
      if (target !== 0) {
        assertRange(buffer, target, 0, `${name} section`);
      }
      return [name, target === 0 ? null : target];
    }),
  );

  const records = {};
  for (const [name, definition] of Object.entries(KNOWN_RECORD_SECTIONS)) {
    const offset = pointers[name];
    records[name] =
      offset === null
        ? null
        : decodeKnownSection(
            buffer,
            offset,
            getSectionLength(buffer, pointers, name),
            definition,
            name,
          );
  }

  return {
    source,
    fileSize: buffer.length,
    header: {
      version: buffer.readUInt32LE(0x04),
      metadata: [
        buffer.readUInt16LE(0x08),
        buffer.readUInt16LE(0x0a),
        buffer.readUInt32LE(0x0c),
      ],
      health: buffer.readUInt32LE(0x10),
    },
    pointers,
    records,
  };
}

function decodeMonsterFile(filePath) {
  return decodeMonsterBuffer(
    fs.readFileSync(filePath),
    path.relative(__dirname, filePath),
  );
}

function editError(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function assertArray(value, length, label) {
  if (!Array.isArray(value) || value.length !== length) {
    throw editError(`${label} must be an array with ${length} values`);
  }
}

function writeIntegerValues(buffer, values, offset, width, max, label) {
  const writeValue = width === 1 ? "writeUInt8" : width === 2 ? "writeUInt16LE" : "writeUInt32LE";
  values.forEach((value, index) => {
    if (!Number.isInteger(value) || value < 0 || value > max) {
      throw editError(`${label}[${index}] must be an integer from 0 to ${max}`);
    }
    buffer[writeValue](value, offset + index * width);
  });
}

function writeFloatValues(buffer, values, offset, label) {
  values.forEach((value, index) => {
    if (typeof value !== "number" || !Number.isFinite(value) || !Number.isFinite(Math.fround(value))) {
      throw editError(`${label}[${index}] must be a finite float32 value`);
    }
    buffer.writeFloatLE(value, offset + index * 4);
  });
}

function encodeKnownSection(value, definition, byteLength, label, originalSection) {
  const encoded = Buffer.alloc(byteLength);

  if (definition.format === "bytes") {
    assertArray(value, byteLength, label);
    writeIntegerValues(encoded, value, 0, 1, 0xff, label);
    return encoded;
  }

  if (definition.format === "byteRecords") {
    const recordCount = byteLength / definition.size;
    assertArray(value, recordCount, label);
    value.forEach((record, index) => {
      assertArray(record, definition.size, `${label}[${index}]`);
      writeIntegerValues(encoded, record, index * definition.size, 1, 0xff, `${label}[${index}]`);
    });
    return encoded;
  }

  if (definition.format === "monsterVision") {
    const recordSize = definition.size;
    assertArray(value, byteLength / recordSize, label);
    value.forEach((record, index) => {
      if (!record || typeof record !== "object") {
        throw editError(`${label}[${index}] must be an object`);
      }
      const recordOffset = index * recordSize;
      assertArray(record.leadingUInt16s, 2, `${label}[${index}].leadingUInt16s`);
      assertArray(record.float32Values, 4, `${label}[${index}].float32Values`);
      assertArray(record.trailingUInt16s, 4, `${label}[${index}].trailingUInt16s`);
      writeIntegerValues(
        encoded,
        record.leadingUInt16s,
        recordOffset,
        2,
        0xffff,
        `${label}[${index}].leadingUInt16s`,
      );
      writeFloatValues(encoded, record.float32Values, recordOffset + 4, `${label}[${index}].float32Values`);
      writeIntegerValues(
        encoded,
        record.trailingUInt16s,
        recordOffset + 20,
        2,
        0xffff,
        `${label}[${index}].trailingUInt16s`,
      );
    });
    return encoded;
  }

  if (definition.format === "uint16") {
    assertArray(value, byteLength / 2, label);
    writeIntegerValues(encoded, value, 0, 2, 0xffff, label);
    return encoded;
  }

  if (definition.format === "float32") {
    assertArray(value, byteLength / 4, label);
    if (definition.preserveNaN) {
      if (!Buffer.isBuffer(originalSection) || originalSection.length !== byteLength) {
        throw editError(`${label} requires its original bytes to preserve non-finite values`);
      }
      originalSection.copy(encoded);
      value.forEach((item, index) => {
        const originalValue = originalSection.readFloatLE(index * 4);
        if ((item === null || Number.isNaN(item)) && Number.isNaN(originalValue)) {
          return;
        }
        writeFloatValues(encoded, [item], index * 4, `${label}[${index}]`);
      });
      return encoded;
    }
    writeFloatValues(encoded, value, 0, label);
    return encoded;
  }

  if (definition.format === "enrage") {
    if (!value || typeof value !== "object") {
      throw editError(`${label} must be an object`);
    }
    assertArray(value.leadingUInt16s, 2, `${label}.leadingUInt16s`);
    assertArray(value.remainingFloat32s, (byteLength - 4) / 4, `${label}.remainingFloat32s`);
    writeIntegerValues(encoded, value.leadingUInt16s, 0, 2, 0xffff, `${label}.leadingUInt16s`);
    writeFloatValues(encoded, value.remainingFloat32s, 4, `${label}.remainingFloat32s`);
    return encoded;
  }

  if (definition.format === "captureDying") {
    if (!value || typeof value !== "object") {
      throw editError(`${label} must be an object`);
    }
    if (!Number.isInteger(value.leadingUInt16) || value.leadingUInt16 < 0 || value.leadingUInt16 > 0xffff) {
      throw editError(`${label}.leadingUInt16 must be an integer from 0 to 65535`);
    }
    assertArray(value.remainingBytes, byteLength - 2, `${label}.remainingBytes`);
    encoded.writeUInt16LE(value.leadingUInt16, 0);
    writeIntegerValues(encoded, value.remainingBytes, 2, 1, 0xff, `${label}.remainingBytes`);
    return encoded;
  }

  throw editError(`${label} does not have a supported editable format`);
}

function createEditedMonsterBuffer(sourceBuffer, edits) {
  if (!Buffer.isBuffer(sourceBuffer)) {
    throw editError("Source file contents must be a Buffer");
  }
  if (!edits || typeof edits !== "object" || Array.isArray(edits)) {
    throw editError("Edits must be an object");
  }

  const original = Buffer.from(sourceBuffer);
  const decoded = decodeMonsterBuffer(original);
  const edited = Buffer.from(original);

  for (const [name, value] of Object.entries(edits)) {
    if (name === "health") {
      if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) {
        throw editError("health must be an integer from 0 to 4294967295");
      }
      edited.writeUInt32LE(value, 0x10);
      continue;
    }

    if (OFFSET_RECORD_SECTIONS.has(name)) {
      throw editError(`${name} contains file offsets and is read-only`);
    }

    const definition = KNOWN_RECORD_SECTIONS[name];
    if (!definition || !Object.prototype.hasOwnProperty.call(EDITABLE_RECORD_FORMATS, name)) {
      throw editError(`Unknown or non-editable data section "${name}"`);
    }

    const offset = decoded.pointers[name];
    if (offset === null) {
      throw editError(`${name} is absent in the imported file`);
    }

    const byteLength = getSectionLength(original, decoded.pointers, name);
    const originalSection = original.subarray(offset, offset + byteLength);
    encodeKnownSection(value, definition, byteLength, name, originalSection).copy(edited, offset);
  }

  return edited;
}

module.exports = {
  decodeMonsterBuffer,
  decodeMonsterFile,
  createEditedMonsterBuffer,
  EDITABLE_RECORD_FORMATS,
  EDITABLE_RECORD_FIELD_LABELS,
  OFFSET_RECORD_SECTIONS: Array.from(OFFSET_RECORD_SECTIONS),
};

if (require.main === module) {
  const files = process.argv.slice(2);
  if (files.length === 0) {
    console.error("Usage: node 3D8BBBAC.js <file.3D8BBBAC> [file.3D8BBBAC ...]");
    process.exitCode = 1;
  } else {
    const data = Object.fromEntries(
      files.map((filePath) => [
        path.basename(filePath),
        decodeMonsterFile(filePath),
      ]),
    );
    console.log(JSON.stringify(data, null, 2));
  }
}