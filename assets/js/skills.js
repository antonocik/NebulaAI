/* Installable skill packs: validation, installation, prompt composition. */

import { ICONS, uid } from './util.js';
import { SKILL_CATALOG } from './content.js';
import { state, save } from './store.js';

const MAX_SKILLS = 24;
const MAX_INSTRUCTIONS = 4000;
export const SKILL_MODES = ['chat', 'image', 'video', 'any'];

export const MODE_LABEL = { chat: 'ngobrol', image: 'gambar', video: 'video', any: 'semua mode' };

const nameKey = (name) => name.trim().toLowerCase();

export function normalizeSkill(raw, source = 'impor') {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Skill harus berupa objek JSON.');
  }
  const name = String(raw.name ?? '').trim();
  if (!name) throw new Error('Skill butuh kolom "name".');
  const instructions = String(raw.instructions ?? raw.prompt ?? raw.system ?? '').trim();
  if (instructions.length < 12) throw new Error(`Skill "${name}" butuh "instructions" minimal 12 karakter.`);

  return {
    id: `s_${uid()}`,
    name: name.slice(0, 60),
    nameKey: nameKey(name),
    icon: Object.hasOwn(ICONS, String(raw.icon)) ? String(raw.icon) : 'sparkle',
    summary: String(raw.summary ?? raw.description ?? '').trim().slice(0, 160),
    instructions: instructions.slice(0, MAX_INSTRUCTIONS),
    mode: SKILL_MODES.includes(raw.mode) ? raw.mode : 'any',
    source,
    enabled: raw.enabled !== false,
    installedAt: Date.now(),
  };
}

export function parseSkillJson(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('JSON tidak valid — periksa tanda kutip, koma, dan kurung.');
  }
  const list = Array.isArray(data) ? data : Array.isArray(data?.skills) ? data.skills : [data];
  if (!list.length) throw new Error('Tidak ada skill di dalam JSON.');
  return list.map((item) => normalizeSkill(item));
}

export async function fetchSkillJson(url) {
  const target = url.trim();
  if (!/^https?:\/\//i.test(target)) throw new Error('URL harus dimulai dengan http:// atau https://');
  let response;
  try {
    response = await fetch(target, { headers: { Accept: 'application/json' } });
  } catch {
    throw new Error('Gagal mengambil URL — server tujuan harus mengizinkan CORS.');
  }
  if (!response.ok) throw new Error(`URL menjawab ${response.status}.`);
  return parseSkillJson(await response.text());
}

export const installedSkills = () => state.skills;

export const catalogSkill = (id) => SKILL_CATALOG.find((entry) => entry.id === id) || null;

export function installSkills(list, source = 'impor') {
  const added = [];
  const skipped = [];
  for (const skill of list) {
    if (state.skills.length >= MAX_SKILLS) {
      skipped.push({ name: skill.name, reason: `batas ${MAX_SKILLS} skill tercapai` });
      continue;
    }
    if (state.skills.some((item) => item.nameKey === skill.nameKey)) {
      skipped.push({ name: skill.name, reason: 'sudah terpasang' });
      continue;
    }
    const entry = { ...skill, source };
    state.skills.push(entry);
    added.push(entry);
  }
  if (added.length) save();
  return { added, skipped };
}

export function installFromCatalog(id) {
  const entry = catalogSkill(id);
  if (!entry) throw new Error('Skill tidak ada di katalog.');
  return installSkills([normalizeSkill(entry, 'katalog')], 'katalog');
}

export function removeSkill(id) {
  const index = state.skills.findIndex((skill) => skill.id === id);
  if (index < 0) return null;
  const [removed] = state.skills.splice(index, 1);
  save();
  return removed;
}

export function setSkillEnabled(id, enabled) {
  const skill = state.skills.find((item) => item.id === id);
  if (!skill) return null;
  skill.enabled = enabled;
  save();
  return skill;
}

export const enabledSkills = () => state.skills.filter((skill) => skill.enabled);

const applies = (skill, mode) => skill.enabled && (skill.mode === 'any' || skill.mode === mode);

export function skillsForMode(mode) {
  return state.skills.filter((skill) => applies(skill, mode));
}

/** Extra system-prompt block contributed by chat skills, or '' when none apply. */
export function chatSkillBlock() {
  const active = skillsForMode('chat');
  if (!active.length) return '';
  return '\n\nSkill aktif — patuhi instruksi berikut:\n' +
    active.map((skill) => `### ${skill.name}\n${skill.instructions}`).join('\n\n');
}

/** Suffix appended to image/video prompts so visual skill packs take effect. */
export function promptSkillSuffix(mode) {
  const active = skillsForMode(mode);
  if (!active.length) return '';
  return `\n\nArahan gaya (${active.map((skill) => skill.name).join(', ')}): ` +
    active.map((skill) => skill.instructions).join(' ');
}
