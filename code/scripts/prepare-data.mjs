import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CODE_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(CODE_ROOT, '..');
const OUT_DIR = path.join(CODE_ROOT, 'public', 'data');
const TOPICS_DIR = path.join(OUT_DIR, 'topics');
const ASSETS_SRC_DIR = path.join(REPO_ROOT, 'assets');
const ASSETS_OUT_DIR = path.join(CODE_ROOT, 'public', 'assets');

const routeMap = new Map();
const pendingPayloads = [];
const unresolvedLinks = [];

function ensureCleanDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

function slugify(input) {
  return input
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function shortHash(str) {
  return crypto.createHash('md5').update(str).digest('hex').slice(0, 6);
}

function cleanDisplayTitle(name) {
  return name
    .replace(/\.md$/i, '')
    .replace(/^\d+[\s_-]+/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripHtmlWrappers(md) {
  return md
    .replace(/<div[^>]*>/gi, '')
    .replace(/<\/div>/gi, '')
    .replace(/\r\n/g, '\n');
}

function stripTrailingNavTable(md) {
  return md
    .replace(/\n*(?:---\s*\n+)?\|\s*Previous\s*\|\s*Index\s*\|\s*Next\s*\|[\s\S]*$/i, '')
    .trim();
}

function extractTitle(md, fallback) {
  const m = md.match(/^#\s+(.+)$/m);
  if (!m) return fallback;
  return m[1]
    .replace(/\*\*/g, '')
    .replace(/^[🚀🐳🐧🌿📘🛠️📋🎯📌⚡🟢🟡🔴\s]+/, '')
    .trim();
}

function inferDifficulty(rawText, currentSection, kind) {
  if (kind === 'mcq') return 'MCQ';
  const diffMatch = rawText.match(/\*\*(?:Difficulty|Level):\*\*\s*([^\n|*]+)/i);
  if (diffMatch) {
    const val = diffMatch[1].trim().toLowerCase();
    if (val.includes('scenario')) return 'Scenario';
    if (val.includes('beginner') && val.includes('intermediate')) return 'Intermediate';
    if (val.includes('beginner') || val.includes('basic') || val.includes('junior')) return 'Beginner';
    if (val.includes('intermediate')) return 'Intermediate';
    if (val.includes('advanced') || val.includes('senior') || val.includes('expert') || val.includes('staff')) return 'Advanced';
  }
  const sec = (currentSection || '').toLowerCase();
  if (sec.includes('quick revision') || sec.includes('rapid-fire') || sec.includes('rapid fire')) return 'Rapid-Fire';
  if (sec.includes('beginner') || sec.includes('basic')) return 'Beginner';
  if (sec.includes('intermediate')) return 'Intermediate';
  if (sec.includes('advanced') || sec.includes('expert')) return 'Advanced';
  if (sec.includes('scenario') || sec.includes('triage') || sec.includes('incident')) return 'Scenario';
  if (sec.includes('faq') || sec.includes('frequently asked')) return 'FAQ';
  if (kind === 'scenario') return 'Scenario';
  return 'Core';
}

function cleanAnswerBody(body) {
  let cleaned = stripTrailingNavTable(body.trim());
  cleaned = cleaned.replace(/^\*\*(?:Difficulty|Level):\*\*\s*[^|\n]+\|\s*/i, '');
  cleaned = cleaned.replace(/^\*\*(?:Difficulty|Level):\*\*\s*[^\n]+\n+/i, '');
  cleaned = cleaned.replace(/\n+---\s*$/g, '').trim();
  return cleaned;
}

function cleanNoteBody(rawMd) {
  let md = stripTrailingNavTable(stripHtmlWrappers(rawMd));
  // Strip top # Title if it just repeats the lesson heading
  md = md.replace(/^\s*#\s+.+\n+/, '').trim();
  return md;
}

function parseMcqBlock(body, initialQuestion) {
  const checkboxRegex = /^-\s+\[([ xX])\]\s+(?:\*\*)?([A-D])[\)\.]?(?:\*\*)?\s+(.+)$/gm;
  const boldOptionRegex = /^-\s+\*\*([A-D])\)\*\*\s+(.+)$/gm;

  const options = [];
  let checkedOption = '';
  let firstOptionIdx = -1;

  let match;
  while ((match = checkboxRegex.exec(body)) !== null) {
    if (firstOptionIdx === -1) firstOptionIdx = match.index;
    const isChecked = match[1].toLowerCase() === 'x';
    const key = match[2].toUpperCase();
    if (isChecked) checkedOption = key;
    options.push({ key, text: match[3].trim() });
  }

  if (options.length < 2) {
    options.length = 0;
    firstOptionIdx = -1;
    while ((match = boldOptionRegex.exec(body)) !== null) {
      if (firstOptionIdx === -1) firstOptionIdx = match.index;
      options.push({ key: match[1].toUpperCase(), text: match[2].trim() });
    }
  }

  if (options.length < 2) return null;

  let resolvedQuestion = initialQuestion;
  if (firstOptionIdx > 0 && (!resolvedQuestion || /^Question\s+\d+$/i.test(resolvedQuestion))) {
    const promptBeforeOptions = body.slice(0, firstOptionIdx).trim();
    if (promptBeforeOptions) {
      resolvedQuestion = promptBeforeOptions.replace(/\n+/g, ' ').trim();
    }
  }

  let correctOption = checkedOption;
  let explanationMarkdown = '';

  const detailsMatch = body.match(/<details>[\s\S]*?<\/details>/i);
  if (detailsMatch) {
    const detailsText = detailsMatch[0];
    const ansMatch =
      detailsText.match(/\*\*(?:Correct\s+)?Answer:\s*([A-D])\b[^*]*\*\*/i) ||
      detailsText.match(/(?:Correct\s+)?Answer:\s*\*\*([A-D])\b/i);
    if (ansMatch && !correctOption) correctOption = ansMatch[1].toUpperCase();
    explanationMarkdown = detailsText
      .replace(/<\/?details>/gi, '')
      .replace(/<summary>[\s\S]*?<\/summary>/gi, '')
      .replace(/\*\*(?:Correct\s+)?Answer:\s*[A-D][^*\n]*\*\*\s*/i, '')
      .replace(/^\*\*Explanation:\*\*\s*/i, '')
      .trim();
  } else {
    const tail = body.slice(firstOptionIdx);
    const expMatch = tail.match(/(?:^|\n)(?:\*\*?Explanation:\*?\*?)\s*([\s\S]+)$/i);
    if (expMatch) {
      explanationMarkdown = stripTrailingNavTable(expMatch[1].trim().replace(/^\*|\*$/g, '').trim());
    }
  }

  return {
    resolvedQuestion,
    options,
    correctOption,
    explanationMarkdown: stripTrailingNavTable(explanationMarkdown),
  };
}

function parseMarkdownQA(rawMd, defaultKind = 'qa') {
  const md = stripHtmlWrappers(rawMd);
  const lines = md.split('\n');

  let inFence = false;
  let currentSection = '';
  let currentSubSection = '';
  const items = [];
  const introLines = [];

  let activeItem = null;
  let activeBodyLines = [];
  let pendingRefSection = null;

  const flushPendingRef = () => {
    if (!pendingRefSection) return;
    const body = cleanAnswerBody(pendingRefSection.lines.join('\n'));
    if (body.length > 40) {
      items.push({
        id: `item-${items.length + 1}`,
        number: 'Cheat Sheet',
        question: pendingRefSection.title,
        difficulty: 'Rapid-Fire',
        section: pendingRefSection.title,
        kind: defaultKind === 'scenario' ? 'scenario' : 'reference',
        answerMarkdown: body,
      });
    }
    pendingRefSection = null;
  };

  const flushActive = () => {
    if (!activeItem) return;
    const rawBody = activeBodyLines.join('\n').trim();
    const mcq = parseMcqBlock(rawBody, activeItem.question);
    const difficulty = inferDifficulty(rawBody, activeItem.section, mcq ? 'mcq' : defaultKind);

    if (mcq) {
      items.push({
        id: activeItem.id,
        number: activeItem.number,
        question: mcq.resolvedQuestion || activeItem.question,
        difficulty: 'MCQ',
        section: activeItem.section,
        kind: 'mcq',
        options: mcq.options,
        correctOption: mcq.correctOption,
        answerMarkdown: mcq.explanationMarkdown || cleanAnswerBody(rawBody),
      });
    } else {
      items.push({
        id: activeItem.id,
        number: activeItem.number,
        question: activeItem.question,
        difficulty,
        section: activeItem.section,
        kind: defaultKind === 'scenario' ? 'scenario' : 'qa',
        answerMarkdown: cleanAnswerBody(rawBody),
      });
    }
    activeItem = null;
    activeBodyLines = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (/^```/.test(line.trim())) {
      inFence = !inFence;
      if (activeItem) activeBodyLines.push(line);
      else if (pendingRefSection) pendingRefSection.lines.push(line);
      else introLines.push(line);
      continue;
    }

    if (inFence) {
      if (activeItem) activeBodyLines.push(line);
      else if (pendingRefSection) pendingRefSection.lines.push(line);
      else introLines.push(line);
      continue;
    }

    const qHeading = line.match(/^#{2,4}\s+(?:[^\w#*`]*\s*)?(Q\d+)[\.:]?\s+(.+)$/);
    const qWordHeading = line.match(/^#{2,4}\s+(?:[^\w#*`]*\s*)?(Question\s+\d+)(?:[:\.]\s*(.+))?$/i);
    const numHeading = defaultKind === 'mcq' ? line.match(/^###\s+(\d+)\.\s+(.+)$/) : null;
    const qBold = line.match(/^\*\*(Q\d+)[\.:]?\s+(.+?)\*\*\s*$/);
    const scenHeading = line.match(/^#{2,3}\s+(?:[^\w#*`]*\s*)?(Scenario\s+\d+)[:\.]?\s+(.+)$/i);
    const rapidItem =
      (currentSection.toLowerCase().includes('rapid') || currentSubSection.toLowerCase().includes('rapid')) &&
      line.match(/^(\d+)\.\s+\*\*(.+?)\*\*\s*$/);

    if (qHeading || qWordHeading || numHeading || qBold || scenHeading || rapidItem) {
      pendingRefSection = null;
      flushActive();
      let number = '';
      let question = '';
      if (qHeading) {
        number = qHeading[1];
        question = qHeading[2].trim();
      } else if (qWordHeading) {
        number = qWordHeading[1].replace(/^Question\s+/i, 'Q');
        question = (qWordHeading[2] || qWordHeading[1]).trim();
      } else if (numHeading) {
        number = `Q${numHeading[1]}`;
        question = numHeading[2].trim();
      } else if (qBold) {
        number = qBold[1];
        question = qBold[2].trim();
      } else if (scenHeading) {
        number = scenHeading[1].replace(/\s+/g, ' ');
        question = scenHeading[2].trim();
      } else if (rapidItem) {
        number = `Drill ${rapidItem[1]}`;
        question = rapidItem[2].trim();
      }

      const sectionLabel = currentSubSection || currentSection;
      activeItem = {
        id: `item-${items.length + 1}`,
        number,
        question,
        section: sectionLabel,
      };
      continue;
    }

    const h2 = line.match(/^##\s+(.+)$/);
    const h3 = line.match(/^###\s+(.+)$/);
    const h1 = line.match(/^#\s+(.+)$/);

    if (h1 && !line.startsWith('##')) {
      const label = h1[1].replace(/^[🚀🐳🐧🌿📘🛠️📋🎯📌⚡🟢🟡🔴\s]+/, '').trim();
      if (/^(Part|Chapter|CHAPTER|Phase|PHASE)\b/i.test(label)) {
        flushActive();
        currentSection = label;
        currentSubSection = '';
        continue;
      }
    }

    if (h2) {
      const label = h2[1].replace(/^[🚀🐳🐧🌿📘🛠️📋🎯📌⚡🔌🟢🟡🔴\s]+/u, '').trim();
      flushActive();
      flushPendingRef();
      currentSection = label;
      currentSubSection = '';
      if (items.length > 0 && /cheat\s*sheet|recall\s*drill|port\s*numbers/i.test(label)) {
        pendingRefSection = { title: label, lines: [] };
      } else if (!activeItem && items.length === 0) {
        introLines.push(line);
      }
      continue;
    }

    if (h3) {
      const label = h3[1].replace(/^[🚀🐳🐧🌿📘🛠️📋🎯📌⚡🔌🔍🟢🟡🔴🚨🔬🛠️💻🗣️\s]+/u, '').trim();
      if (activeItem && /^(The Production|Root Cause|Step-by-Step|Exact Diagnostic|Command & Flag Breakdown|Command Breakdown|Ideal Interview|Interview Question|Answer|Why|Alternatives|Common Mistakes|Follow-Up|What the Interviewer)/i.test(label)) {
        activeBodyLines.push(line);
        continue;
      }
      if (currentSection.toLowerCase().includes('rapid') || /^(?:[A-D]\.|Section\s+\d+)/i.test(label)) {
        flushActive();
        currentSubSection = label;
        continue;
      }
    }

    if (activeItem) {
      activeBodyLines.push(line);
    } else if (pendingRefSection) {
      pendingRefSection.lines.push(line);
    } else if (items.length === 0) {
      introLines.push(line);
    }
  }

  flushActive();
  flushPendingRef();

  const cleanIntro = stripTrailingNavTable(
    introLines
      .filter((l) => !/\[🏠 Master Index\]|\*\*.*Interview Preparation System/i.test(l))
      .join('\n')
      .replace(/^\s*#\s+.+\n+/, '')
      .trim()
  );

  return {
    introMarkdown: cleanIntro.slice(0, 12000),
    items,
  };
}

function parseReferenceSections(rawMd) {
  const md = stripTrailingNavTable(stripHtmlWrappers(rawMd));
  const lines = md.split('\n');
  let inFence = false;
  const sections = [];
  let current = null;

  for (const line of lines) {
    if (/^```/.test(line.trim())) inFence = !inFence;
    const h2 = !inFence && line.match(/^##\s+(.+)$/);
    if (h2) {
      if (current && current.body.join('\n').trim()) {
        sections.push(current);
      }
      const title = h2[1].replace(/^[🚀🐳🐧🌿📘🛠️📋🎯📌⚡🟢🟡🔴\s]+/, '').trim();
      current = { title, body: [] };
      continue;
    }
    if (current) {
      current.body.push(line);
    }
  }
  if (current && current.body.join('\n').trim()) {
    sections.push(current);
  }

  return sections
    .filter((s) => !/^(Master Index|Table of Contents|Overview & Objective)/i.test(s.title))
    .map((s, idx) => ({
      id: `ref-${idx + 1}`,
      number: `Ref ${idx + 1}`,
      question: s.title,
      difficulty: 'Reference',
      section: 'Reference Guide',
      kind: 'reference',
      answerMarkdown: s.body.join('\n').trim(),
    }));
}

function cleanReadmeOverview(rawMd) {
  let md = stripHtmlWrappers(rawMd);
  md = md
    .split('\n')
    .filter((line) => !/img\.shields\.io|\[!\[/i.test(line))
    .join('\n')
    .replace(/^\s*#\s+.+\n+/, '')
    .trim();
  return stripTrailingNavTable(md).slice(0, 16000);
}

function normalizeRepoPath(p) {
  return p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

function registerRoute(repoRelPath, spaUrl) {
  if (!repoRelPath) return;
  const key = normalizeRepoPath(repoRelPath);
  if (!routeMap.has(key)) {
    routeMap.set(key, spaUrl);
  }
}

function syncPublicAssets() {
  ensureCleanDir(ASSETS_OUT_DIR);
  if (!fs.existsSync(ASSETS_SRC_DIR)) return;
  const assetFiles = collectFilesRecursive(ASSETS_SRC_DIR, () => true);
  for (const srcFile of assetFiles) {
    const relFromAssets = path.relative(ASSETS_SRC_DIR, srcFile).replace(/\\/g, '/');
    const destFile = path.join(ASSETS_OUT_DIR, relFromAssets);
    fs.mkdirSync(path.dirname(destFile), { recursive: true });
    fs.copyFileSync(srcFile, destFile);
    registerRoute(`assets/${relFromAssets}`, `./assets/${relFromAssets}`);
  }
}

function resolveRelativeHref(href, sourceRelPath) {
  if (!href) return href;
  if (/^(https?:|mailto:|tel:|data:)/i.test(href)) return href;
  if (href.startsWith('#')) return href;

  const hashIdx = href.indexOf('#');
  const rawPathPart = hashIdx === -1 ? href : href.slice(0, hashIdx);
  const fragment = hashIdx === -1 ? '' : href.slice(hashIdx + 1);
  const cleanPathPart = rawPathPart.split('?')[0];
  if (!cleanPathPart) {
    return fragment ? `#${fragment}` : href;
  }

  let decodedPath = cleanPathPart;
  try {
    decodedPath = decodeURIComponent(cleanPathPart);
  } catch {
    // keep raw path if malformed percent encoding
  }

  const sourceDir = path.posix.dirname(sourceRelPath.replace(/\\/g, '/'));
  const combined = sourceDir === '.' ? decodedPath : `${sourceDir}/${decodedPath}`;
  const normalized = path.posix.normalize(combined).replace(/\/+$/, '').toLowerCase();

  let target = routeMap.get(normalized);
  if (!target && normalized.endsWith('/readme.md')) {
    target = routeMap.get(normalized.slice(0, -'/readme.md'.length));
  }

  if (!target) {
    unresolvedLinks.push({ source: sourceRelPath, href, resolved: normalized });
    return href;
  }

  if (target.startsWith('#/')) {
    if (fragment) {
      const sep = target.includes('?') ? '&' : '?';
      return `${target}${sep}anchor=${encodeURIComponent(fragment)}`;
    }
    return target;
  }

  return fragment ? `${target}#${fragment}` : target;
}

function rewriteMarkdownLinks(markdown, sourceRelPath) {
  if (!markdown || !sourceRelPath) return markdown;
  const lines = markdown.split('\n');
  let inFence = false;
  let fenceChar = '';
  const outLines = [];

  for (const line of lines) {
    const trimmed = line.trim();
    const fenceMatch = trimmed.match(/^(```+|~~~+)/);
    if (fenceMatch) {
      const ch = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = ch;
      } else if (ch === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      outLines.push(line);
      continue;
    }

    if (inFence) {
      outLines.push(line);
      continue;
    }

    let result = '';
    let i = 0;
    while (i < line.length) {
      if (line[i] === '`') {
        let ticks = 1;
        while (line[i + ticks] === '`') ticks++;
        const closeIdx = line.indexOf('`'.repeat(ticks), i + ticks);
        if (closeIdx !== -1) {
          result += line.slice(i, closeIdx + ticks);
          i = closeIdx + ticks;
          continue;
        }
      }

      if (line[i] === '[' && line[i - 1] !== '\\') {
        let j = i + 1;
        let bracketDepth = 1;
        while (j < line.length && bracketDepth > 0) {
          if (line[j] === '`' && line[j - 1] !== '\\') {
            let ticks = 1;
            while (line[j + ticks] === '`') ticks++;
            const closeTick = line.indexOf('`'.repeat(ticks), j + ticks);
            if (closeTick !== -1) {
              j = closeTick + ticks;
              continue;
            }
          }
          if (line[j] === '[' && line[j - 1] !== '\\') bracketDepth++;
          else if (line[j] === ']' && line[j - 1] !== '\\') bracketDepth--;
          j++;
        }

        if (bracketDepth === 0 && line[j] === '(') {
          let k = j + 1;
          let parenDepth = 1;
          while (k < line.length && parenDepth > 0) {
            if (line[k] === '(' && line[k - 1] !== '\\') parenDepth++;
            else if (line[k] === ')' && line[k - 1] !== '\\') parenDepth--;
            k++;
          }
          if (parenDepth === 0) {
            const label = line.slice(i + 1, j - 1);
            const rawInner = line.slice(j + 1, k - 1).trim();
            const spaceMatch = rawInner.match(/^(\S+)(\s+[\s\S]+)?$/);
            if (spaceMatch) {
              const rawHref = spaceMatch[1];
              const titlePart = spaceMatch[2] || '';
              const unwrappedHref =
                rawHref.startsWith('<') && rawHref.endsWith('>') ? rawHref.slice(1, -1) : rawHref;
              const rewrittenHref = resolveRelativeHref(unwrappedHref, sourceRelPath);
              const rewrittenLabel = rewriteMarkdownLinks(label, sourceRelPath);
              result += `[${rewrittenLabel}](${rewrittenHref}${titlePart})`;
              i = k;
              continue;
            }
          }
        }
      }

      result += line[i];
      i++;
    }
    outLines.push(result);
  }

  return outLines.join('\n');
}

function writeModuleFile(slug, payload, sourceRelPath = '') {
  pendingPayloads.push({ slug, payload, sourceRelPath });
}

function flushPendingPayloads() {
  for (const { slug, payload, sourceRelPath } of pendingPayloads) {
    if (payload.overviewMarkdown && sourceRelPath) {
      payload.overviewMarkdown = rewriteMarkdownLinks(payload.overviewMarkdown, sourceRelPath);
    }
    if (payload.introMarkdown && sourceRelPath) {
      payload.introMarkdown = rewriteMarkdownLinks(payload.introMarkdown, sourceRelPath);
    }
    if (Array.isArray(payload.notes)) {
      for (const note of payload.notes) {
        note.markdown = rewriteMarkdownLinks(note.markdown, note.sourcePath);
      }
    }
    if (Array.isArray(payload.scenarios)) {
      for (const scen of payload.scenarios) {
        scen.markdown = rewriteMarkdownLinks(scen.markdown, scen.sourcePath);
      }
    }
    if (Array.isArray(payload.items)) {
      for (const item of payload.items) {
        const itemSrc = item._sourcePath || sourceRelPath || payload.sourcePath;
        if (item.answerMarkdown && itemSrc) {
          item.answerMarkdown = rewriteMarkdownLinks(item.answerMarkdown, itemSrc);
        }
        delete item._sourcePath;
      }
    }
    if (Array.isArray(payload.mcqs)) {
      for (const mcq of payload.mcqs) {
        const mcqSrc = mcq._sourcePath || sourceRelPath || payload.sourcePath;
        if (mcq.answerMarkdown && mcqSrc) {
          mcq.answerMarkdown = rewriteMarkdownLinks(mcq.answerMarkdown, mcqSrc);
        }
        delete mcq._sourcePath;
      }
    }

    const filePath = path.join(TOPICS_DIR, `${slug}.json`);
    fs.writeFileSync(filePath, JSON.stringify(payload), 'utf8');
  }
}

function processMarkdownSource({
  collectionId,
  topicId,
  topicTitle,
  filePath,
  moduleTitleOverride,
  kind = 'qa',
  order = 0,
}) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const relPath = path.relative(REPO_ROOT, filePath).replace(/\\/g, '/');
  const fileName = path.basename(filePath);
  const title = moduleTitleOverride || extractTitle(raw, cleanDisplayTitle(fileName));

  const parsed = parseMarkdownQA(raw, kind);
  let items = parsed.items;
  let effectiveKind = kind;

  if (items.length === 0) {
    items = parseReferenceSections(raw);
    effectiveKind = 'reference';
  }

  if (items.length === 0) return [];

  const hashSuffix = shortHash(relPath);
  const rawSlug = `${collectionId}-${topicId}-${slugify(title)}-${hashSuffix}`;
  const slug =
    (collectionId === 'networking-qa' || collectionId === 'scenarios') && rawSlug.length > 100
      ? `${rawSlug.slice(0, 93)}-${hashSuffix}`
      : rawSlug.slice(0, 100);
  const difficulties = Array.from(new Set(items.map((i) => i.difficulty)));
  const taggedItems = items.map((item) => ({ ...item, _sourcePath: relPath }));

  registerRoute(relPath, `#/module/${encodeURIComponent(slug)}`);

  const modulePayload = {
    id: slug,
    slug,
    title,
    subtitle: `${topicTitle} • ${items.length} items`,
    collectionId,
    topicId,
    topicTitle,
    sourcePath: relPath,
    kind: effectiveKind,
    introMarkdown: parsed.introMarkdown,
    items: taggedItems,
  };

  writeModuleFile(slug, modulePayload, relPath);

  return [
    {
      id: slug,
      slug,
      title,
      kind: effectiveKind,
      order,
      partIndex: 0,
      questionCount: items.length,
      noteCount: 0,
      scenarioCount: effectiveKind === 'scenario' ? items.length : 0,
      mcqCount: items.filter((i) => i.kind === 'mcq').length,
      difficulties,
      sourcePath: relPath,
      dataFile: `data/topics/${slug}.json`,
      searchEntries: items.map((item) => ({
        id: `${slug}::${item.id}`,
        itemId: item.id,
        moduleId: slug,
        moduleTitle: title,
        topicId,
        topicTitle,
        collectionId,
        number: item.number,
        question: item.question,
        difficulty: item.difficulty,
        kind: item.kind,
        targetTab: item.kind === 'mcq' ? 'mcq' : 'qa',
      })),
    },
  ];
}

function processRoadmapSubModule({
  topicId,
  topicTitle,
  subDirPath,
  order,
}) {
  const subName = path.basename(subDirPath);
  const title = cleanDisplayTitle(subName);
  const relDir = path.relative(REPO_ROOT, subDirPath).replace(/\\/g, '/');

  const mdFiles = fs
    .readdirSync(subDirPath, { withFileTypes: true })
    .filter((f) => f.isFile() && f.name.toLowerCase().endsWith('.md') && f.name.toLowerCase() !== 'readme.md')
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  if (mdFiles.length === 0) return null;

  const slug = `roadmap-${topicId}-${slugify(subName)}-${shortHash(relDir)}`.slice(0, 100);
  const encodedSlug = encodeURIComponent(slug);

  const notes = [];
  const scenarios = [];
  const qaItems = [];
  const mcqItems = [];

  registerRoute(relDir, `#/module/${encodedSlug}`);
  registerRoute(`${relDir}/readme.md`, `#/module/${encodedSlug}`);

  for (const entry of mdFiles) {
    const filePath = path.join(subDirPath, entry.name);
    const raw = fs.readFileSync(filePath, 'utf8');
    const relPath = path.relative(REPO_ROOT, filePath).replace(/\\/g, '/');
    const lower = entry.name.toLowerCase();
    const docTitle = extractTitle(raw, cleanDisplayTitle(entry.name));

    if (lower.includes('mcq')) {
      const parsed = parseMarkdownQA(raw, 'mcq');
      for (const it of parsed.items) {
        mcqItems.push({
          ...it,
          id: `mcq-${mcqItems.length + 1}`,
          number: `Q${mcqItems.length + 1}`,
          kind: 'mcq',
          _sourcePath: relPath,
        });
      }
      if (parsed.items.length > 0) {
        registerRoute(relPath, `#/module/${encodedSlug}?tab=mcq`);
      }
      // Fallback if MCQ file only has prompt bullets without options
      if (parsed.items.length === 0) {
        const cleaned = cleanNoteBody(raw);
        if (cleaned.length > 20) {
          const noteId = `note-${notes.length + 1}`;
          notes.push({
            id: noteId,
            title: docTitle,
            markdown: cleaned,
            sourcePath: relPath,
            category: 'revision',
          });
          registerRoute(relPath, `#/module/${encodedSlug}?tab=notes&item=${noteId}`);
        }
      }
    } else if (lower.includes('interview')) {
      const parsed = parseMarkdownQA(raw, 'qa');
      for (const it of parsed.items) {
        qaItems.push({
          ...it,
          id: `qa-${qaItems.length + 1}`,
          _sourcePath: relPath,
        });
      }
      if (parsed.items.length > 0) {
        registerRoute(relPath, `#/module/${encodedSlug}?tab=qa`);
      }
      if (parsed.items.length === 0) {
        const cleaned = cleanNoteBody(raw);
        if (cleaned.length > 20) {
          const noteId = `note-${notes.length + 1}`;
          notes.push({
            id: noteId,
            title: docTitle,
            markdown: cleaned,
            sourcePath: relPath,
            category: 'revision',
          });
          registerRoute(relPath, `#/module/${encodedSlug}?tab=notes&item=${noteId}`);
        }
      }
    } else if (lower.includes('scenario') || lower.includes('troubleshoot')) {
      const cleaned = cleanNoteBody(raw);
      if (cleaned.length > 20) {
        const scenId = `scen-${scenarios.length + 1}`;
        scenarios.push({
          id: scenId,
          title: docTitle,
          markdown: cleaned,
          sourcePath: relPath,
          category: lower.includes('troubleshoot') ? 'troubleshooting' : 'scenario',
        });
        registerRoute(relPath, `#/module/${encodedSlug}?tab=scenarios&item=${scenId}`);
      }
    } else {
      const cleaned = cleanNoteBody(raw);
      if (cleaned.length > 20) {
        const category = lower.includes('hands-on') || lower.includes('practice')
          ? 'practice'
          : lower.includes('revision')
          ? 'revision'
          : 'note';
        const noteId = `note-${notes.length + 1}`;
        notes.push({
          id: noteId,
          title: docTitle,
          markdown: cleaned,
          sourcePath: relPath,
          category,
        });
        registerRoute(relPath, `#/module/${encodedSlug}?tab=notes&item=${noteId}`);
      }
    }
  }

  if (notes.length === 0 && scenarios.length === 0 && qaItems.length === 0 && mcqItems.length === 0) {
    return null;
  }

  const difficulties = Array.from(
    new Set([...qaItems.map((i) => i.difficulty), ...(mcqItems.length ? ['MCQ'] : [])])
  );

  const payload = {
    id: slug,
    slug,
    title,
    subtitle: `${topicTitle} • ${notes.length} Study Notes • ${qaItems.length} Q&As • ${mcqItems.length} MCQs`,
    collectionId: 'roadmap',
    topicId,
    topicTitle,
    sourcePath: relDir,
    kind: 'study-unit',
    introMarkdown: '',
    notes,
    scenarios,
    items: qaItems,
    mcqs: mcqItems,
  };

  writeModuleFile(slug, payload, relDir);

  const searchEntries = [
    ...notes.map((n, idx) => ({
      id: `${slug}::${n.id}`,
      itemId: n.id,
      moduleId: slug,
      moduleTitle: title,
      topicId,
      topicTitle,
      collectionId: 'roadmap',
      number: `Note ${idx + 1}`,
      question: n.title,
      difficulty: 'Study Note',
      kind: 'study-unit',
      targetTab: 'notes',
    })),
    ...scenarios.map((s, idx) => ({
      id: `${slug}::${s.id}`,
      itemId: s.id,
      moduleId: slug,
      moduleTitle: title,
      topicId,
      topicTitle,
      collectionId: 'roadmap',
      number: `Case ${idx + 1}`,
      question: s.title,
      difficulty: 'Scenario',
      kind: 'study-unit',
      targetTab: 'scenarios',
    })),
    ...qaItems.map((q) => ({
      id: `${slug}::${q.id}`,
      itemId: q.id,
      moduleId: slug,
      moduleTitle: title,
      topicId,
      topicTitle,
      collectionId: 'roadmap',
      number: q.number,
      question: q.question,
      difficulty: q.difficulty,
      kind: q.kind,
      targetTab: 'qa',
    })),
    ...mcqItems.map((m) => ({
      id: `${slug}::${m.id}`,
      itemId: m.id,
      moduleId: slug,
      moduleTitle: title,
      topicId,
      topicTitle,
      collectionId: 'roadmap',
      number: m.number,
      question: m.question,
      difficulty: 'MCQ',
      kind: 'mcq',
      targetTab: 'mcq',
    })),
  ];

  return {
    id: slug,
    slug,
    title,
    kind: 'study-unit',
    order,
    partIndex: 0,
    questionCount: qaItems.length + mcqItems.length,
    noteCount: notes.length,
    scenarioCount: scenarios.length,
    mcqCount: mcqItems.length,
    difficulties,
    sourcePath: relDir,
    dataFile: `data/topics/${slug}.json`,
    searchEntries,
  };
}

function collectFilesRecursive(dir, predicate) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(full, predicate));
    } else if (entry.isFile() && predicate(full, entry.name)) {
      results.push(full);
    }
  }
  return results;
}

function main() {
  console.log('Preparing complete static study notes, Q&As, and MCQs...');
  ensureCleanDir(TOPICS_DIR);
  syncPublicAssets();
  registerRoute('README.md', '#/');

  const collections = [];
  const searchIndex = [];

  // 1. Core Interview Banks (02_Questions) — Scenario modules moved into Scenario-Based collection
  const qBankRoot = path.join(REPO_ROOT, '02_Questions');
  const coreTopics = [];
  const coreBankScenarioModules = [];
  if (fs.existsSync(qBankRoot)) {
    const topicDirs = fs.readdirSync(qBankRoot, { withFileTypes: true }).filter((d) => d.isDirectory());
    const topicMetaMap = {
      docker: { title: 'Docker Interview Bank', description: 'Complete Docker Engine, Images, Containers, Networking, Compose, Security & Troubleshooting Q&As', icon: 'container' },
      git: { title: 'Git Interview Bank', description: 'Git Internals, Branching, Rebasing, Conflict Resolution & Workflows Q&As', icon: 'git-branch' },
      linux: { title: 'Linux Interview Bank', description: 'Linux Kernel, File Systems, Permissions, Processes, Systemd, Networking & Triage Q&As', icon: 'terminal' },
    };

    for (const dir of topicDirs) {
      const topicId = slugify(dir.name);
      const meta = topicMetaMap[topicId] || { title: cleanDisplayTitle(dir.name), description: `${dir.name} interview preparation`, icon: 'book' };
      const interviewDir = path.join(qBankRoot, dir.name, 'interview');
      const files = collectFilesRecursive(fs.existsSync(interviewDir) ? interviewDir : path.join(qBankRoot, dir.name), (_full, name) =>
        name.toLowerCase().endsWith('.md') && name.toLowerCase() !== 'readme.md'
      );

      const modules = [];
      files.forEach((f, idx) => {
        const lower = path.basename(f).toLowerCase();
        if (lower.includes('scenario')) {
          const mods = processMarkdownSource({
            collectionId: 'scenarios',
            topicId: '23-core-bank-production-scenarios-docker-git-linux',
            topicTitle: '23 — Core Bank Production Scenarios (Docker, Git & Linux)',
            filePath: f,
            moduleTitleOverride: `${cleanDisplayTitle(dir.name)} — ${cleanDisplayTitle(path.basename(f))}`,
            kind: 'scenario',
            order: coreBankScenarioModules.length + 1,
          });
          for (const m of mods) {
            searchIndex.push(...m.searchEntries);
            const { searchEntries: _, ...cleanMod } = m;
            coreBankScenarioModules.push(cleanMod);
          }
          return;
        }

        const mods = processMarkdownSource({
          collectionId: 'core-banks',
          topicId,
          topicTitle: meta.title,
          filePath: f,
          kind: 'qa',
          order: idx + 1,
        });
        for (const m of mods) {
          searchIndex.push(...m.searchEntries);
          const { searchEntries: _, ...cleanMod } = m;
          modules.push(cleanMod);
        }
      });

      if (modules.length > 0) {
        const topicUrl = `#/topic/core-banks/${encodeURIComponent(topicId)}`;
        const bankRel = path.relative(REPO_ROOT, path.join(qBankRoot, dir.name)).replace(/\\/g, '/');
        const interviewRel = path.relative(REPO_ROOT, interviewDir).replace(/\\/g, '/');
        registerRoute(bankRel, topicUrl);
        registerRoute(`${bankRel}/README.md`, topicUrl);
        registerRoute(interviewRel, topicUrl);
        registerRoute(`${interviewRel}/README.md`, topicUrl);

        const readmePath = path.join(fs.existsSync(interviewDir) ? interviewDir : path.join(qBankRoot, dir.name), 'README.md');
        const readmeRelPath = path.relative(REPO_ROOT, readmePath).replace(/\\/g, '/');
        let overviewFile = '';
        if (fs.existsSync(readmePath)) {
          const overviewMd = cleanReadmeOverview(fs.readFileSync(readmePath, 'utf8'));
          if (overviewMd.length > 40) {
            const ovSlug = `overview-core-banks-${topicId}`;
            writeModuleFile(ovSlug, { id: ovSlug, title: meta.title, overviewMarkdown: overviewMd }, readmeRelPath);
            overviewFile = `data/topics/${ovSlug}.json`;
          }
        }
        coreTopics.push({
          id: topicId,
          title: meta.title,
          description: meta.description,
          icon: meta.icon,
          overviewFile,
          moduleCount: modules.length,
          questionCount: modules.reduce((acc, m) => acc + m.questionCount, 0),
          noteCount: 0,
          mcqCount: modules.reduce((acc, m) => acc + (m.mcqCount || 0), 0),
          modules,
        });
      }
    }
  }

  collections.push({
    id: 'core-banks',
    title: 'Core Interview Banks',
    subtitle: 'Deep-dive categorized interview preparation for Docker, Git, and Linux',
    topics: coreTopics,
  });
  const certificationsRoot = path.join(CODE_ROOT, 'content', 'certifications');
  const certTopics = [];
  if (fs.existsSync(certificationsRoot)) {
    const certMetaMap = {
      azure: {
        title: 'Microsoft Azure (AZ-900 · AZ-104 · AZ-400 · AZ-305)',
        shortTitle: 'Azure Unified Notes, Labs & Exam (AZ-900 · AZ-104 · AZ-400 · AZ-305)',
        description: 'Single unified Azure certification prep track combining Notes, Production Hands-On Labs & Tough Real-Exam MCQs across AZ-900, AZ-104, AZ-400, and AZ-305.',
        icon: 'award',
      },
      aws: {
        title: 'AWS (CLF · SAA · DVA · SOA · DOP)',
        shortTitle: 'AWS Unified Notes, Labs & Exam',
        description: 'Unified AWS certification study notes, production hands-on labs, and tough exam-grade MCQs.',
        icon: 'award',
      },
      terraform: {
        title: 'HashiCorp Terraform Associate',
        shortTitle: 'Terraform Unified Notes, Labs & Exam',
        description: 'Unified Terraform certification study notes, IaC hands-on labs, and tough exam-grade MCQs.',
        icon: 'award',
      },
    };

    const certDirs = fs
      .readdirSync(certificationsRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    for (const certDir of certDirs) {
      const certTopicId = slugify(certDir.name);
      const certMeta = certMetaMap[certTopicId] || {
        title: cleanDisplayTitle(certDir.name),
        shortTitle: `${cleanDisplayTitle(certDir.name)} Unified Notes, Labs & Exam`,
        description: `Unified certification study notes, hands-on labs, and exam MCQs for ${cleanDisplayTitle(certDir.name)}.`,
        icon: 'award',
      };

      const certPath = path.join(certificationsRoot, certDir.name);
      const certRelDir = path.relative(REPO_ROOT, certPath).replace(/\\/g, '/');
      const notesDir = path.join(certPath, 'notes');
      const labsDir = path.join(certPath, 'labs');

      const noteFiles = collectFilesRecursive(
        notesDir,
        (_full, name) => name.toLowerCase().endsWith('.md') && name.toLowerCase() !== 'readme.md'
      ).sort((a, b) => {
        const trackRank = (p) => {
          const norm = p.replace(/\\/g, '/').toLowerCase();
          if (norm.includes('/az-900/') || norm.includes('az-900')) return 1;
          if (norm.includes('/az-104/') || norm.includes('az-104')) return 2;
          if (norm.includes('/az-400/') || norm.includes('az-400')) return 3;
          if (norm.includes('/az-305/') || norm.includes('az-305')) return 4;
          return 9;
        };
        const rDiff = trackRank(a) - trackRank(b);
        if (rDiff !== 0) return rDiff;
        return path.basename(a).localeCompare(path.basename(b), undefined, { numeric: true });
      });
      const labFiles = collectFilesRecursive(
        labsDir,
        (_full, name) =>
          (name.toLowerCase().endsWith('.md') || name.toLowerCase().endsWith('.json')) &&
          name.toLowerCase() !== 'readme.md'
      );

      const notes = [];
      const scenarios = [];
      const mcqs = [];

      const slug = `cert-${certTopicId}-unified-study-labs-exam`.slice(0, 100);
      const encodedSlug = encodeURIComponent(slug);

      const detectNoteTrack = (relPath, docTitle) => {
        const hay = `${relPath} ${docTitle}`.toLowerCase();
        if (hay.includes('/az-900/') || /\baz[-_\s]?900\b/.test(hay)) {
          return { track: 'AZ-900', trackLabel: 'AZ-900 · Azure Fundamentals' };
        }
        if (hay.includes('/az-104/') || /\baz[-_\s]?104\b/.test(hay)) {
          return { track: 'AZ-104', trackLabel: 'AZ-104 · Azure Administrator' };
        }
        if (hay.includes('/az-400/') || /\baz[-_\s]?400\b/.test(hay)) {
          return { track: 'AZ-400', trackLabel: 'AZ-400 · DevOps Engineer' };
        }
        if (hay.includes('/az-305/') || /\baz[-_\s]?305\b/.test(hay)) {
          return { track: 'AZ-305', trackLabel: 'AZ-305 · Solutions Architect' };
        }
        return null;
      };

      for (const filePath of noteFiles) {
        const raw = fs.readFileSync(filePath, 'utf8');
        const relPath = path.relative(REPO_ROOT, filePath).replace(/\\/g, '/');
        const docTitle = extractTitle(raw, cleanDisplayTitle(path.basename(filePath)));
        const cleaned = cleanNoteBody(raw);
        if (cleaned.length > 20) {
          const noteId = `note-${notes.length + 1}`;
          const trackInfo = detectNoteTrack(relPath, docTitle);
          notes.push({
            id: noteId,
            title: docTitle,
            markdown: cleaned,
            sourcePath: relPath,
            category: 'note',
            ...(trackInfo || {}),
          });
          registerRoute(relPath, `#/module/${encodedSlug}?tab=notes&item=${noteId}`);
        }
      }

      for (const filePath of labFiles) {
        const raw = fs.readFileSync(filePath, 'utf8');
        const relPath = path.relative(REPO_ROOT, filePath).replace(/\\/g, '/');
        const lower = path.basename(filePath).toLowerCase();
        const docTitle = extractTitle(raw, cleanDisplayTitle(path.basename(filePath)));

        if (lower.endsWith('.json')) {
          try {
            const bank = JSON.parse(raw);
            const caseStudiesById = new Map();
            if (Array.isArray(bank.caseStudies)) {
              for (const cs of bank.caseStudies) {
                if (cs && cs.id) caseStudiesById.set(cs.id, cs);
              }
            }
            const rawItems = Array.isArray(bank.questions) ? bank.questions : [];
            const inferredTrackFromPath = relPath.toLowerCase().includes('/az-104/')
              ? 'AZ-104'
              : relPath.toLowerCase().includes('/az-900/')
              ? 'AZ-900'
              : bank.examTrack || undefined;
            for (const q of rawItems) {
              const idxNum = mcqs.length + 1;
              const attachedCase = q.caseStudyId ? caseStudiesById.get(q.caseStudyId) : q.caseStudy;
              const resolvedTrack = q.examTrack || inferredTrackFromPath;
              mcqs.push({
                id: q.id || `mcq-${idxNum}`,
                number: `Q${idxNum}`,
                question: q.question || '',
                difficulty: q.difficultyLevel === 'easy' ? 'Easy' : q.difficultyLevel === 'hard' ? 'Hard' : 'MCQ',
                section: q.section || (q.difficultyLevel === 'easy' ? `${resolvedTrack || 'Azure'} Easy Bank` : `${resolvedTrack || 'Azure'} Hard Exam`),
                kind: 'mcq',
                questionType: q.questionType || 'single',
                difficultyLevel: q.difficultyLevel || 'hard',
                examTrack: resolvedTrack || undefined,
                variantGroup: q.variantGroup || undefined,
                domainId: q.domainId || undefined,
                domainLabel: q.domainLabel || undefined,
                examTags: Array.isArray(q.examTags) ? q.examTags : undefined,
                options: Array.isArray(q.options) ? q.options : undefined,
                correctOption: q.correctOption || undefined,
                correctOptions: Array.isArray(q.correctOptions) ? q.correctOptions : undefined,
                selectCount: typeof q.selectCount === 'number' ? q.selectCount : undefined,
                reorderConfig: q.reorderConfig || undefined,
                dropdownConfig: q.dropdownConfig || undefined,
                caseStudy: attachedCase || undefined,
                answerMarkdown: q.answerMarkdown || '',
                _sourcePath: relPath,
              });
            }
            if (rawItems.length > 0) {
              registerRoute(relPath, `#/module/${encodedSlug}?tab=mcq`);
            }
          } catch (err) {
            console.error(`Failed to parse JSON exam bank ${relPath}:`, err);
            throw err;
          }
          continue;
        }

        if (lower.includes('mcq') || lower.includes('exam') || lower.includes('quiz')) {
          const parsed = parseMarkdownQA(raw, 'mcq');
          for (const it of parsed.items) {
            if (it.kind === 'mcq') {
              const txt = `${it.question} ${it.answerMarkdown || ''}`.toLowerCase();
              let inferredDomain = 'D2';
              if (/\b(az-900|capex|opex|shared responsibility|iaas|paas|saas|composite sla|sla|availability|hybrid cloud|consumption|serverless|agility|elasticity)\b/.test(txt)) {
                inferredDomain = 'D1';
              } else if (/\b(policy|exemption|lock|readonly|cannotdelete|purview|cost|budget|savings plan|reserved|spot|pricing|tag|bicep|arm|what-if|monitor|kql|advisor|service health|pipeline|terraform|gitops|devops|arc|cloud shell)\b/.test(txt)) {
                inferredDomain = 'D3';
              }
              mcqs.push({
                ...it,
                id: `mcq-${mcqs.length + 1}`,
                number: `Q${mcqs.length + 1}`,
                kind: 'mcq',
                questionType: 'single',
                difficultyLevel: lower.includes('tough') || lower.includes('hard') ? 'hard' : undefined,
                domainId: inferredDomain,
                _sourcePath: relPath,
              });
            }
          }
          if (parsed.items.length > 0) {
            registerRoute(relPath, `#/module/${encodedSlug}?tab=mcq`);
            continue;
          }
        }

        const cleaned = cleanNoteBody(raw);
        if (cleaned.length > 20) {
          const scenId = `scen-${scenarios.length + 1}`;
          scenarios.push({
            id: scenId,
            title: docTitle,
            markdown: cleaned,
            sourcePath: relPath,
            category: 'practice',
          });
          registerRoute(relPath, `#/module/${encodedSlug}?tab=scenarios&item=${scenId}`);
        }
      }

      if (notes.length === 0 && scenarios.length === 0 && mcqs.length === 0) continue;

      registerRoute(certRelDir, `#/module/${encodedSlug}`);

      const payload = {
        id: slug,
        slug,
        title: certMeta.shortTitle,
        subtitle: `${certMeta.title} • ${notes.length} Notes • ${scenarios.length} Hands-On Labs • ${mcqs.length} Tough Exam MCQs`,
        collectionId: 'certifications',
        topicId: certTopicId,
        topicTitle: certMeta.title,
        sourcePath: certRelDir,
        kind: 'study-unit',
        introMarkdown: '',
        notes,
        scenarios,
        items: [],
        mcqs,
      };

      writeModuleFile(slug, payload, certRelDir);

      const searchEntries = [
        ...notes.map((n, idx) => ({
          id: `${slug}::${n.id}`,
          itemId: n.id,
          moduleId: slug,
          moduleTitle: certMeta.shortTitle,
          topicId: certTopicId,
          topicTitle: certMeta.title,
          collectionId: 'certifications',
          number: `Note ${idx + 1}`,
          question: n.title,
          difficulty: 'Cert Note',
          kind: 'study-unit',
          targetTab: 'notes',
        })),
        ...scenarios.map((s, idx) => ({
          id: `${slug}::${s.id}`,
          itemId: s.id,
          moduleId: slug,
          moduleTitle: certMeta.shortTitle,
          topicId: certTopicId,
          topicTitle: certMeta.title,
          collectionId: 'certifications',
          number: `Lab ${idx + 1}`,
          question: s.title,
          difficulty: 'Cert Lab',
          kind: 'study-unit',
          targetTab: 'scenarios',
        })),
        ...mcqs.map((m) => ({
          id: `${slug}::${m.id}`,
          itemId: m.id,
          moduleId: slug,
          moduleTitle: certMeta.shortTitle,
          topicId: certTopicId,
          topicTitle: certMeta.title,
          collectionId: 'certifications',
          number: m.number,
          question: m.question,
          difficulty: 'Exam MCQ',
          kind: 'mcq',
          targetTab: 'mcq',
        })),
      ];

      searchIndex.push(...searchEntries);

      const unifiedMod = {
        id: slug,
        slug,
        title: certMeta.shortTitle,
        kind: 'study-unit',
        order: 1,
        partIndex: 0,
        questionCount: mcqs.length,
        noteCount: notes.length,
        scenarioCount: scenarios.length,
        mcqCount: mcqs.length,
        difficulties: mcqs.length > 0 ? ['Exam MCQ', 'Hands-On Lab'] : ['Hands-On Lab'],
        sourcePath: certRelDir,
        dataFile: `data/topics/${slug}.json`,
      };

      const topicUrl = `#/topic/certifications/${encodeURIComponent(certTopicId)}`;
      registerRoute(`${certRelDir}/README.md`, topicUrl);

      const readmePath = path.join(certPath, 'README.md');
      let overviewFile = '';
      if (fs.existsSync(readmePath)) {
        const overviewMd = cleanReadmeOverview(fs.readFileSync(readmePath, 'utf8'));
        if (overviewMd.length > 40) {
          const ovSlug = `overview-certifications-${certTopicId}`;
          const readmeRelPath = path.relative(REPO_ROOT, readmePath).replace(/\\/g, '/');
          writeModuleFile(ovSlug, { id: ovSlug, title: certMeta.title, overviewMarkdown: overviewMd }, readmeRelPath);
          overviewFile = `data/topics/${ovSlug}.json`;
        }
      }

      certTopics.push({
        id: certTopicId,
        title: certMeta.title,
        description: certMeta.description,
        icon: certMeta.icon,
        overviewFile,
        moduleCount: 1,
        questionCount: unifiedMod.questionCount,
        noteCount: unifiedMod.noteCount,
        mcqCount: unifiedMod.mcqCount,
        modules: [unifiedMod],
      });
    }
  }

  // 2. Cloud & DevOps Roadmap Stages 01–23 (Stage 24 separated into its own sidebar section)
  const roadmapRoot = path.join(REPO_ROOT, '01_roadmap');
  const roadmapTopics = [];
  const scenarioTopics = [];

  if (fs.existsSync(roadmapRoot)) {
    const stageDirs = fs
      .readdirSync(roadmapRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    for (const stage of stageDirs) {
      const stagePath = path.join(roadmapRoot, stage.name);
      const topicId = slugify(stage.name);
      const isStage24 = stage.name.startsWith('24');

      if (isStage24) {
        const stageRel = path.relative(REPO_ROOT, stagePath).replace(/\\/g, '/');
        const domainDirs = fs
          .readdirSync(stagePath, { withFileTypes: true })
          .filter((d) => d.isDirectory())
          .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

        domainDirs.forEach((domDir) => {
          const domPath = path.join(stagePath, domDir.name);
          const domTopicId = slugify(domDir.name);
          const domTitle = domDir.name.replace(/^(\d+)-/, '$1 — ').replace(/-/g, ' ');
          const domFiles = collectFilesRecursive(domPath, (_full, name) =>
            name.toLowerCase().endsWith('.md') && name.toLowerCase() !== 'readme.md'
          );

          const domModules = [];
          domFiles.forEach((f, idx) => {
            const fileLabel = cleanDisplayTitle(path.basename(f));
            const mods = processMarkdownSource({
              collectionId: 'scenarios',
              topicId: domTopicId,
              topicTitle: domTitle,
              filePath: f,
              moduleTitleOverride: fileLabel,
              kind: 'scenario',
              order: idx + 1,
            });
            for (const m of mods) {
              searchIndex.push(...m.searchEntries);
              const { searchEntries: _, ...cleanMod } = m;
              domModules.push(cleanMod);
            }
          });

          if (domModules.length > 0) {
            const domTopicUrl = `#/topic/scenarios/${encodeURIComponent(domTopicId)}`;
            const domRel = path.relative(REPO_ROOT, domPath).replace(/\\/g, '/');
            registerRoute(domRel, domTopicUrl);
            registerRoute(`${domRel}/README.md`, domTopicUrl);

            scenarioTopics.push({
              id: domTopicId,
              title: domTitle,
              description: `Production incidents, architecture scaling, security recovery & rapid-fire drills for ${domTitle}`,
              icon: 'flame',
              overviewFile: '',
              moduleCount: domModules.length,
              questionCount: domModules.reduce((acc, m) => acc + m.questionCount, 0),
              noteCount: 0,
              mcqCount: domModules.reduce((acc, m) => acc + (m.mcqCount || 0), 0),
              modules: domModules,
            });
          }
        });

        if (scenarioTopics.length > 0) {
          const firstTopicUrl = `#/topic/scenarios/${encodeURIComponent(scenarioTopics[0].id)}`;
          registerRoute(stageRel, firstTopicUrl);
          registerRoute(`${stageRel}/README.md`, firstTopicUrl);
        }
        continue;
      }

      const modules = [];
      const subDirs = fs
        .readdirSync(stagePath, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

      subDirs.forEach((sub, idx) => {
        const mod = processRoadmapSubModule({
          topicId,
          topicTitle: stage.name,
          subDirPath: path.join(stagePath, sub.name),
          order: idx + 1,
        });
        if (mod) {
          searchIndex.push(...mod.searchEntries);
          const { searchEntries: _, ...cleanMod } = mod;
          modules.push(cleanMod);
        }
      });

      if (modules.length > 0) {
        const topicUrl = `#/topic/roadmap/${encodeURIComponent(topicId)}`;
        const stageRel = path.relative(REPO_ROOT, stagePath).replace(/\\/g, '/');
        registerRoute(stageRel, topicUrl);
        registerRoute(`${stageRel}/README.md`, topicUrl);

        const readmePath = path.join(stagePath, 'README.md');
        const readmeRelPath = path.relative(REPO_ROOT, readmePath).replace(/\\/g, '/');
        let overviewFile = '';
        if (fs.existsSync(readmePath)) {
          const overviewMd = cleanReadmeOverview(fs.readFileSync(readmePath, 'utf8'));
          if (overviewMd.length > 40) {
            const ovSlug = `overview-roadmap-${topicId}`;
            writeModuleFile(ovSlug, { id: ovSlug, title: stage.name, overviewMarkdown: overviewMd }, readmeRelPath);
            overviewFile = `data/topics/${ovSlug}.json`;
          }
        }
        roadmapTopics.push({
          id: topicId,
          title: stage.name,
          description: `Complete study notes, scenarios, troubleshooting, interview Q&As, and interactive quizzes for ${stage.name}`,
          icon: 'layers',
          overviewFile,
          moduleCount: modules.length,
          questionCount: modules.reduce((acc, m) => acc + m.questionCount, 0),
          noteCount: modules.reduce(
            (acc, m) => acc + (m.noteCount || 0) + (m.kind === 'study-unit' ? m.scenarioCount || 0 : 0),
            0
          ),
          mcqCount: modules.reduce((acc, m) => acc + (m.mcqCount || 0), 0),
          modules,
        });
      }
    }
  }

  collections.push({
    id: 'roadmap',
    title: 'Cloud & DevOps Roadmap (Stages 01–23)',
    subtitle: 'Full technical study notes, directory/port references, scenarios, interview Q&As, and interactive quizzes',
    topics: roadmapTopics,
  });

  // Include supplemental website-only scenario domains (Domains 21–22: Testing/QA & Web/Messaging/Build Tools)
  const extraScenariosRoot = path.join(CODE_ROOT, 'content', 'scenarios-qa');
  if (fs.existsSync(extraScenariosRoot)) {
    const extraDomainDirs = fs
      .readdirSync(extraScenariosRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    for (const domDir of extraDomainDirs) {
      const domPath = path.join(extraScenariosRoot, domDir.name);
      const domTopicId = slugify(domDir.name);
      const domTitle = domDir.name.replace(/^(\d+)-/, '$1 — ').replace(/-/g, ' ');
      const domFiles = collectFilesRecursive(domPath, (_full, name) =>
        name.toLowerCase().endsWith('.md') && name.toLowerCase() !== 'readme.md'
      );

      const domModules = [];
      domFiles.forEach((f, idx) => {
        const fileLabel = cleanDisplayTitle(path.basename(f));
        const mods = processMarkdownSource({
          collectionId: 'scenarios',
          topicId: domTopicId,
          topicTitle: domTitle,
          filePath: f,
          moduleTitleOverride: fileLabel,
          kind: 'scenario',
          order: idx + 1,
        });
        for (const m of mods) {
          searchIndex.push(...m.searchEntries);
          const { searchEntries: _, ...cleanMod } = m;
          domModules.push(cleanMod);
        }
      });

      if (domModules.length > 0) {
        scenarioTopics.push({
          id: domTopicId,
          title: domTitle,
          description: `Production incidents, architecture scaling, security recovery & rapid-fire drills for ${domTitle}`,
          icon: 'flame',
          overviewFile: '',
          moduleCount: domModules.length,
          questionCount: domModules.reduce((acc, m) => acc + m.questionCount, 0),
          noteCount: 0,
          mcqCount: 0,
          modules: domModules,
        });
      }
    }
  }

  if (coreBankScenarioModules.length > 0) {
    scenarioTopics.push({
      id: '23-core-bank-production-scenarios-docker-git-linux',
      title: '23 — Core Bank Production Scenarios (Docker, Git & Linux)',
      description: '75 real-world Docker, Git, and Linux production troubleshooting scenarios with root cause & CLI fixes',
      icon: 'flame',
      overviewFile: '',
      moduleCount: coreBankScenarioModules.length,
      questionCount: coreBankScenarioModules.reduce((acc, m) => acc + m.questionCount, 0),
      noteCount: 0,
      mcqCount: 0,
      modules: coreBankScenarioModules,
    });
  }

  if (scenarioTopics.length > 0) {
    scenarioTopics.sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));
    collections.push({
      id: 'scenarios',
      title: 'Scenario-Based Interview Questions & Answers',
      subtitle: 'Complete basic-to-senior, production, RHCSA, NGINX, Redis, testing, and multi-tool scenarios with command/flag explanations',
      topics: scenarioTopics,
    });
  }

  // 3. Website-Only Q&A Sections (code/content/networking-qa) grouped by Phase 01–11
  const networkingQaRoot = path.join(CODE_ROOT, 'content', 'networking-qa');
  const phaseDefinitions = [
    { min: 1, max: 12, id: 'phase-01-computer-networking', title: 'Phase 01 — Computer Networking', description: 'Chapters 01–12 · Foundational networking, IP addressing, subnetting, routing, NAT & troubleshooting', icon: 'network' },
    { min: 13, max: 20, id: 'phase-02-ssh-and-network-security', title: 'Phase 02 — SSH & Network Security', description: 'Chapters 13–20 · Secure remote access, SSH keys/tunnels, Linux firewalls & VPNs', icon: 'network' },
    { min: 21, max: 27, id: 'phase-03-linux-system-administration', title: 'Phase 03 — Linux System Administration', description: 'Chapters 21–27 · Master Linux fundamentals, permissions, processes, boot, storage & monitoring', icon: 'terminal' },
    { min: 28, max: 31, id: 'phase-04-programming-and-automation', title: 'Phase 04 — Programming & Automation', description: 'Chapters 28–31 · Bash scripting, Python for DevOps, task scheduling & Git/GitHub', icon: 'terminal' },
    { min: 32, max: 35, id: 'phase-05-web-servers-and-app-infra', title: 'Phase 05 — Web Servers & App Infra', description: 'Chapters 32–35 · HTTP/HTTPS/TLS, NGINX/Apache reverse proxies, app deployment & databases', icon: 'layers' },
    { min: 36, max: 39, id: 'phase-06-containers-and-cicd', title: 'Phase 06 — Containers & CI/CD', description: 'Chapters 36–39 · Docker containerization, CI/CD engineering, GitHub Actions & Azure DevOps', icon: 'container' },
    { min: 40, max: 42, id: 'phase-07-iac-and-config-management', title: 'Phase 07 — IaC & Config Management', description: 'Chapters 40–42 · Terraform, Ansible & advanced infrastructure automation', icon: 'layers' },
    { min: 43, max: 45, id: 'phase-08-cloud-computing', title: 'Phase 08 — Cloud Computing', description: 'Chapters 43–45 · Cloud fundamentals, Microsoft Azure & Amazon Web Services (AWS)', icon: 'layers' },
    { min: 46, max: 49, id: 'phase-09-kubernetes-and-orchestration', title: 'Phase 09 — Kubernetes & Orchestration', description: 'Chapters 46–49 · Kubernetes control plane, workloads, storage, networking, Helm & operations', icon: 'container' },
    { min: 50, max: 56, id: 'phase-10-security-observability-sre', title: 'Phase 10 — Security, Observability & SRE', description: 'Chapters 50–56 · DevSecOps, monitoring, SRE, microservices, GitOps, service mesh & platform engineering', icon: 'layers' },
    { min: 57, max: 62, id: 'phase-11-practical-production-projects', title: 'Phase 11 — Practical Production Projects', description: 'Chapters 57–62 · End-to-end Linux, Azure, CI/CD, Kubernetes, DevSecOps & IDP labs', icon: 'flame' },
  ];

  const networkingTopics = [];
  if (fs.existsSync(networkingQaRoot)) {
    const chapterFiles = collectFilesRecursive(
      networkingQaRoot,
      (_full, name) => name.toLowerCase().endsWith('.md') && name.toLowerCase() !== 'readme.md'
    );

    const phaseBuckets = phaseDefinitions.map((p) => ({ ...p, modules: [] }));

    chapterFiles.forEach((f, idx) => {
      const base = path.basename(f);
      const numMatch = base.match(/^(\d+)/);
      const chNum = numMatch ? Number(numMatch[1]) : idx + 1;
      const bucket = phaseBuckets.find((p) => chNum >= p.min && chNum <= p.max) || phaseBuckets[0];

      const raw = fs.readFileSync(f, 'utf8');
      const chapterTitle = extractTitle(raw, cleanDisplayTitle(base));
      const mods = processMarkdownSource({
        collectionId: 'networking-qa',
        topicId: bucket.id,
        topicTitle: bucket.title,
        filePath: f,
        moduleTitleOverride: chapterTitle,
        kind: 'qa',
        order: chNum,
      });

      for (const m of mods) {
        searchIndex.push(...m.searchEntries);
        const { searchEntries: _, ...cleanMod } = m;
        bucket.modules.push(cleanMod);
      }
    });

    for (const bucket of phaseBuckets) {
      if (bucket.modules.length === 0) continue;
      networkingTopics.push({
        id: bucket.id,
        title: bucket.title,
        description: bucket.description,
        icon: bucket.icon,
        overviewFile: '',
        moduleCount: bucket.modules.length,
        questionCount: bucket.modules.reduce((acc, m) => acc + m.questionCount, 0),
        noteCount: 0,
        mcqCount: bucket.modules.reduce((acc, m) => acc + (m.mcqCount || 0), 0),
        modules: bucket.modules,
      });
    }
  }

  if (networkingTopics.length > 0) {
    collections.push({
      id: 'networking-qa',
      title: 'DevOps & Cloud Q&A (62 Chapters)',
      subtitle: 'Complete 11-Phase Question & Answer Curriculum covering Networking, Linux, Automation, Cloud & Kubernetes',
      topics: networkingTopics,
    });
  }

  if (certTopics.length > 0) {
    collections.push({
      id: 'certifications',
      title: 'Certifications',
      subtitle: 'Unified certification tracks combining Notes, Hands-On Labs & Tough Real-Exam MCQs (Azure active · AWS & Terraform next)',
      topics: certTopics,
    });
  }

  const totalTopics = collections.reduce((a, c) => a + c.topics.length, 0);
  const totalModules = collections.reduce((a, c) => a + c.topics.reduce((b, t) => b + t.modules.length, 0), 0);
  const totalQuestions = collections.reduce((a, c) => a + c.topics.reduce((b, t) => b + t.questionCount, 0), 0);
  const totalNotes = collections.reduce((a, c) => a + c.topics.reduce((b, t) => b + (t.noteCount || 0), 0), 0);
  const totalMcqs = collections.reduce((a, c) => a + c.topics.reduce((b, t) => b + (t.mcqCount || 0), 0), 0);

  const catalog = {
    generatedAt: new Date().toISOString(),
    stats: {
      collections: collections.length,
      topics: totalTopics,
      modules: totalModules,
      questions: totalQuestions,
      notes: totalNotes,
      mcqs: totalMcqs,
    },
    collections,
  };

  flushPendingPayloads();

  fs.writeFileSync(path.join(OUT_DIR, 'catalog.json'), JSON.stringify(catalog), 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'search-index.json'), JSON.stringify(searchIndex), 'utf8');

  if (unresolvedLinks.length > 0) {
    console.warn(`Warning: ${unresolvedLinks.length} relative links could not be mapped to SPA routes:`);
    for (const u of unresolvedLinks.slice(0, 20)) {
      console.warn(`  ${u.source} -> ${u.href} (resolved: ${u.resolved})`);
    }
  }

  console.log(
    `Prepared ${totalNotes} detailed study note files + ${totalQuestions} Q&As/MCQs (${totalMcqs} quizzes) across ${totalModules} modules (${totalTopics} topics).`
  );
}

main();
