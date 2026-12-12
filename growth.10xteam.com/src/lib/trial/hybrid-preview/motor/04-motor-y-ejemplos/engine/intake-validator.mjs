/**
 * Zero-dependency JSON Schema Draft 2020-12 validator for local offline QA.
 * Supports: type (string or array), const, enum, pattern, minLength, maxLength,
 * minimum, maximum, minItems, maxItems, uniqueItems, required, additionalProperties,
 * properties, items, anyOf, allOf, if/then, contains, format ('uri').
 */

function matchesType(val, expected) {
  if (Array.isArray(expected)) return expected.some((t) => matchesType(val, t));
  if (expected === 'null') return val === null;
  if (expected === 'array') return Array.isArray(val);
  if (expected === 'object') return typeof val === 'object' && val !== null && !Array.isArray(val);
  if (expected === 'integer') return typeof val === 'number' && Number.isInteger(val);
  if (expected === 'number') return typeof val === 'number' && Number.isFinite(val);
  return typeof val === expected;
}

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function isValidUri(str) {
  if (typeof str !== 'string') return false;
  try {
    const u = new URL(str);
    return Boolean(u.protocol && u.host);
  } catch {
    return false;
  }
}

export function validateSchema(schema, data, path = '$') {
  const errors = [];
  if (!schema || typeof schema !== 'object') return errors;

  if ('const' in schema) {
    if (!deepEqual(data, schema.const)) {
      errors.push(`${path}: expected constant ${JSON.stringify(schema.const)}, got ${JSON.stringify(data)}`);
    }
  }

  if ('enum' in schema) {
    if (!schema.enum.some((e) => deepEqual(data, e))) {
      errors.push(`${path}: value ${JSON.stringify(data)} not in enum ${JSON.stringify(schema.enum)}`);
    }
  }

  if ('type' in schema) {
    if (!matchesType(data, schema.type)) {
      errors.push(`${path}: expected type ${JSON.stringify(schema.type)}, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`);
      return errors;
    }
  }

  if (typeof data === 'string') {
    if ('minLength' in schema && data.length < schema.minLength) {
      errors.push(`${path}: length ${data.length} < minLength ${schema.minLength}`);
    }
    if ('maxLength' in schema && data.length > schema.maxLength) {
      errors.push(`${path}: length ${data.length} > maxLength ${schema.maxLength}`);
    }
    if ('pattern' in schema) {
      const rx = new RegExp(schema.pattern);
      if (!rx.test(data)) {
        errors.push(`${path}: string ${JSON.stringify(data.slice(0, 60))} does not match pattern ${schema.pattern}`);
      }
    }
    if (schema.format === 'uri' && !isValidUri(data)) {
      errors.push(`${path}: invalid URI format`);
    }
  }

  if (typeof data === 'number') {
    if ('minimum' in schema && data < schema.minimum) {
      errors.push(`${path}: ${data} < minimum ${schema.minimum}`);
    }
    if ('maximum' in schema && data > schema.maximum) {
      errors.push(`${path}: ${data} > maximum ${schema.maximum}`);
    }
  }

  if (Array.isArray(data)) {
    if ('minItems' in schema && data.length < schema.minItems) {
      errors.push(`${path}: array length ${data.length} < minItems ${schema.minItems}`);
    }
    if ('maxItems' in schema && data.length > schema.maxItems) {
      errors.push(`${path}: array length ${data.length} > maxItems ${schema.maxItems}`);
    }
    if (schema.uniqueItems) {
      const seen = new Set();
      for (const item of data) {
        const key = JSON.stringify(item);
        if (seen.has(key)) {
          errors.push(`${path}: duplicate item found with uniqueItems=true`);
          break;
        }
        seen.add(key);
      }
    }
    if (schema.items) {
      data.forEach((item, idx) => {
        errors.push(...validateSchema(schema.items, item, `${path}[${idx}]`));
      });
    }
    if (schema.contains) {
      const anyMatch = data.some((item) => validateSchema(schema.contains, item, path).length === 0);
      if (!anyMatch) {
        errors.push(`${path}: array does not contain required matching item`);
      }
    }
  }

  if (data !== null && typeof data === 'object' && !Array.isArray(data)) {
    const keyCount = Object.keys(data).length;
    if ('minProperties' in schema && keyCount < schema.minProperties) {
      errors.push(`${path}: object property count ${keyCount} < minProperties ${schema.minProperties}`);
    }
    if ('maxProperties' in schema && keyCount > schema.maxProperties) {
      errors.push(`${path}: object property count ${keyCount} > maxProperties ${schema.maxProperties}`);
    }
    if (Array.isArray(schema.required)) {
      for (const req of schema.required) {
        if (!Object.prototype.hasOwnProperty.call(data, req)) {
          errors.push(`${path}: missing required property '${req}'`);
        }
      }
    }
    const props = schema.properties || {};
    for (const [k, v] of Object.entries(data)) {
      if (Object.prototype.hasOwnProperty.call(props, k)) {
        errors.push(...validateSchema(props[k], v, `${path}.${k}`));
      } else if (schema.additionalProperties === false) {
        errors.push(`${path}: additional property '${k}' is not allowed`);
      }
    }
  }

  if (Array.isArray(schema.anyOf)) {
    const ok = schema.anyOf.some((sub) => validateSchema(sub, data, path).length === 0);
    if (!ok) {
      errors.push(`${path}: value does not satisfy anyOf schemas`);
    }
  }

  if (Array.isArray(schema.allOf)) {
    for (const sub of schema.allOf) {
      errors.push(...validateSchema(sub, data, path));
    }
  }

  if (schema.if && schema.then) {
    const condOk = validateSchema(schema.if, data, path).length === 0;
    if (condOk) {
      errors.push(...validateSchema(schema.then, data, path));
    }
  }

  return errors;
}
