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

function parseMcqBlock(body, initialQuestion) {
  // Match either `- [x] A) text`, `- [ ] A) text`, or `- **A)** text`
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

  // If question heading was generic (like "Question 1"), extract prompt text before the first option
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
    const ansMatch = detailsText.match(/\*\*(?:Correct\s+)?Answer:\s*([A-D])\b[^*]*\*\*/i) ||
      detailsText.match(/(?:Correct\s+)?Answer:\s*\*\*([A-D])\b/i);
    if (ansMatch && !correctOption) correctOption = ansMatch[1].toUpperCase();
    explanationMarkdown = detailsText
      .replace(/<\/?details>/gi, '')
      .replace(/<summary>[\s\S]*?<\/summary>/gi, '')
      .replace(/\*\*(?:Correct\s+)?Answer:\s*[A-D][^*\n]*\*\*\s*/i, '')
      .replace(/^\*\*Explanation:\*\*\s*/i, '')
      .trim();
  } else {
    // Check inline *Explanation: ...* or **Explanation:** ... after options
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
      else introLines.push(line);
      continue;
    }

    if (inFence) {
      if (activeItem) activeBodyLines.push(line);
      else introLines.push(line);
      continue;
    }

    // Question patterns:
    // 1) ### Q1. Title  or ### Q1: Title  or ## Q1. Title
    const qHeading = line.match(/^#{2,4}\s+(?:[^\w#*`]*\s*)?(Q\d+)[\.:]?\s+(.+)$/);
    // 2) ### Question 1  or ### Question 1: Title  or ### 1. Question text (in MCQ/QA files)
    const qWordHeading = line.match(/^#{2,4}\s+(?:[^\w#*`]*\s*)?(Question\s+\d+)(?:[:\.]\s*(.+))?$/i);
    const numHeading = defaultKind === 'mcq' ? line.match(/^###\s+(\d+)\.\s+(.+)$/) : null;
    // 3) **Q1. Title**
    const qBold = line.match(/^\*\*(Q\d+)[\.:]?\s+(.+?)\*\*\s*$/);
    // 4) ## Scenario 1: Title or ### Scenario 1: Title or ## 📌 Scenario 1: Title
    const scenHeading = line.match(/^#{2,3}\s+(?:[^\w#*`]*\s*)?(Scenario\s+\d+)[:\.]?\s+(.+)$/i);
    // 5) Numbered rapid-fire: 1. **Question?**
    const rapidItem =
      (currentSection.toLowerCase().includes('rapid') || currentSubSection.toLowerCase().includes('rapid')) &&
      line.match(/^(\d+)\.\s+\*\*(.+?)\*\*\s*$/);

    if (qHeading || qWordHeading || numHeading || qBold || scenHeading || rapidItem) {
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
      const label = h2[1].replace(/^[🚀🐳🐧🌿📘🛠️📋🎯📌⚡🟢🟡🔴\s]+/, '').trim();
      flushActive();
      currentSection = label;
      currentSubSection = '';
      if (!activeItem && items.length === 0) {
        introLines.push(line);
      }
      continue;
    }

    if (h3) {
      const label = h3[1].replace(/^[🚀🐳🐧🌿📘🛠️📋🎯📌⚡🟢🟡🔴🚨🔬🛠️💻🗣️\s]+/, '').trim();
      if (activeItem && /^(The Production|Root Cause|Step-by-Step|Exact Diagnostic|Ideal Interview|Interview Question|Answer|Why|Alternatives|Common Mistakes|Follow-Up|What the Interviewer)/i.test(label)) {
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
    } else if (items.length === 0) {
      introLines.push(line);
    }
  }

  flushActive();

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

function splitLargeModule(items, baseTitle, baseMeta) {
  const CHUNK_SIZE = 50;
  if (items.length <= 75) {
    return [{ title: baseTitle, items, partIndex: 0 }];
  }

  const chunks = [];
  let bucket = [];
  let bucketLabel = '';

  for (const item of items) {
    if (bucket.length >= CHUNK_SIZE) {
      chunks.push({
        title: `${baseTitle} — Part ${chunks.length + 1}${bucketLabel ? `: ${bucketLabel}` : ''}`,
        items: bucket,
        partIndex: chunks.length + 1,
      });
      bucket = [];
      bucketLabel = '';
    }
    if (!bucketLabel && item.section) {
      bucketLabel = item.section.replace(/^Chapter\s+\d+\s*[—-]\s*/i, '').slice(0, 40);
    }
    bucket.push(item);
  }
  if (bucket.length > 0) {
    chunks.push({
      title: `${baseTitle} — Part ${chunks.length + 1}${bucketLabel ? `: ${bucketLabel}` : ''}`,
      items: bucket,
      partIndex: chunks.length + 1,
    });
  }
  return chunks.map((c, idx) => ({ ...c, subtitle: `${baseMeta} • Part ${idx + 1} of ${chunks.length}` }));
}

function cleanReadmeOverview(rawMd) {
  let md = stripHtmlWrappers(rawMd);
  // Remove shields.io badge lines and top title heading
  md = md
    .split('\n')
    .filter((line) => !/img\.shields\.io|\[!\[/i.test(line))
    .join('\n')
    .replace(/^\s*#\s+.+\n+/, '')
    .trim();
  // Convert relative markdown links to plain bold text so broken .md links aren't clickable
  md = md.replace(/\[([^\]]+)\]\(\.\/[^)]+\)/g, '$1');
  return stripTrailingNavTable(md).slice(0, 16000);
}

function writeModuleFile(slug, payload) {
  const filePath = path.join(TOPICS_DIR, `${slug}.json`);
  fs.writeFileSync(filePath, JSON.stringify(payload), 'utf8');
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

  const parts = splitLargeModule(items, title, topicTitle);
  const createdModules = [];

  for (const part of parts) {
    const rawSlug = `${collectionId}-${topicId}-${slugify(part.title)}-${shortHash(relPath + part.partIndex)}`;
    const slug = rawSlug.slice(0, 100);
    const difficulties = Array.from(new Set(part.items.map((i) => i.difficulty)));

    const modulePayload = {
      id: slug,
      slug,
      title: part.title,
      subtitle: part.subtitle || `${topicTitle} • ${part.items.length} items`,
      collectionId,
      topicId,
      topicTitle,
      sourcePath: relPath,
      kind: effectiveKind,
      introMarkdown: part.partIndex <= 1 ? parsed.introMarkdown : '',
      items: part.items,
    };

    writeModuleFile(slug, modulePayload);

    createdModules.push({
      id: slug,
      slug,
      title: part.title,
      kind: effectiveKind,
      order,
      partIndex: part.partIndex,
      questionCount: part.items.length,
      difficulties,
      sourcePath: relPath,
      dataFile: `data/topics/${slug}.json`,
      searchEntries: part.items.map((item) => ({
        id: `${slug}::${item.id}`,
        itemId: item.id,
        moduleId: slug,
        moduleTitle: part.title,
        topicId,
        topicTitle,
        collectionId,
        number: item.number,
        question: item.question,
        difficulty: item.difficulty,
        kind: item.kind,
      })),
    });
  }

  return createdModules;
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
  console.log('Preparing static Q&A data from repository...');
  ensureCleanDir(TOPICS_DIR);

  const collections = [];
  const searchIndex = [];

  // 1. Core Interview Banks (02_Questions)
  const qBankRoot = path.join(REPO_ROOT, '02_Questions');
  const coreTopics = [];
  if (fs.existsSync(qBankRoot)) {
    const topicDirs = fs.readdirSync(qBankRoot, { withFileTypes: true }).filter((d) => d.isDirectory());
    const topicMetaMap = {
      docker: { title: 'Docker Interview Bank', description: 'Complete Docker Engine, Images, Containers, Networking, Compose, Security & Troubleshooting Q&As', icon: 'container' },
      git: { title: 'Git Interview Bank', description: 'Git Internals, Branching, Rebasing, Conflict Resolution, Workflows & Scenarios', icon: 'git-branch' },
      linux: { title: 'Linux Interview Bank', description: 'Linux Kernel, File Systems, Permissions, Processes, Systemd, Networking & Triage', icon: 'terminal' },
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
        const kind = lower.includes('scenario') || lower.includes('troubleshooting') ? 'scenario' : 'qa';
        const mods = processMarkdownSource({
          collectionId: 'core-banks',
          topicId,
          topicTitle: meta.title,
          filePath: f,
          kind,
          order: idx + 1,
        });
        for (const m of mods) {
          searchIndex.push(...m.searchEntries);
          const { searchEntries: _, ...cleanMod } = m;
          modules.push(cleanMod);
        }
      });

      if (modules.length > 0) {
        const readmePath = path.join(fs.existsSync(interviewDir) ? interviewDir : path.join(qBankRoot, dir.name), 'README.md');
        let overviewFile = '';
        if (fs.existsSync(readmePath)) {
          const overviewMd = cleanReadmeOverview(fs.readFileSync(readmePath, 'utf8'));
          if (overviewMd.length > 40) {
            const ovSlug = `overview-core-banks-${topicId}`;
            writeModuleFile(ovSlug, { id: ovSlug, title: meta.title, overviewMarkdown: overviewMd });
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

  // 2. 24-Stage Cloud & DevOps Roadmap (01_roadmap)
  const roadmapRoot = path.join(REPO_ROOT, '01_roadmap');
  const roadmapTopics = [];
  if (fs.existsSync(roadmapRoot)) {
    const stageDirs = fs
      .readdirSync(roadmapRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    for (const stage of stageDirs) {
      const stagePath = path.join(roadmapRoot, stage.name);
      const topicId = slugify(stage.name);
      const isStage24 = stage.name.startsWith('24');

      const files = collectFilesRecursive(stagePath, (_full, name) => {
        const lower = name.toLowerCase();
        if (!lower.endsWith('.md') || lower === 'readme.md') return false;
        if (isStage24) return true;
        return lower.includes('interview') || lower.includes('mcq');
      });

      const modules = [];
      files.forEach((f, idx) => {
        const lower = path.basename(f).toLowerCase();
        const relFromStage = path.relative(stagePath, f).replace(/\\/g, '/');
        const parentFolder = path.dirname(relFromStage);
        const parentLabel = parentFolder && parentFolder !== '.' ? cleanDisplayTitle(path.basename(parentFolder)) : '';

        let kind = 'qa';
        if (lower.includes('mcq')) kind = 'mcq';
        else if (isStage24 || lower.includes('scenario') || lower.includes('troubleshooting')) kind = 'scenario';

        const fileLabel = cleanDisplayTitle(path.basename(f));
        const modTitle = parentLabel ? `${parentLabel} — ${fileLabel}` : fileLabel;

        const mods = processMarkdownSource({
          collectionId: 'roadmap',
          topicId,
          topicTitle: stage.name,
          filePath: f,
          moduleTitleOverride: modTitle,
          kind,
          order: idx + 1,
        });
        for (const m of mods) {
          searchIndex.push(...m.searchEntries);
          const { searchEntries: _, ...cleanMod } = m;
          modules.push(cleanMod);
        }
      });

      if (modules.length > 0) {
        const readmePath = path.join(stagePath, 'README.md');
        let overviewFile = '';
        if (fs.existsSync(readmePath)) {
          const overviewMd = cleanReadmeOverview(fs.readFileSync(readmePath, 'utf8'));
          if (overviewMd.length > 40) {
            const ovSlug = `overview-roadmap-${topicId}`;
            writeModuleFile(ovSlug, { id: ovSlug, title: stage.name, overviewMarkdown: overviewMd });
            overviewFile = `data/topics/${ovSlug}.json`;
          }
        }
        roadmapTopics.push({
          id: topicId,
          title: stage.name,
          description: isStage24
            ? '200 Production incidents, triage drills, and candidate verbal pitches across 20 domains'
            : `Interview Q&As and interactive MCQ assessments for ${stage.name}`,
          icon: isStage24 ? 'flame' : 'layers',
          overviewFile,
          moduleCount: modules.length,
          questionCount: modules.reduce((acc, m) => acc + m.questionCount, 0),
          modules,
        });
      }
    }
  }

  collections.push({
    id: 'roadmap',
    title: 'Cloud & DevOps Roadmap',
    subtitle: 'Technical interview Q&As, interactive MCQs, and Stage 24 production scenarios',
    topics: roadmapTopics,
  });

  const totalTopics = collections.reduce((a, c) => a + c.topics.length, 0);
  const totalModules = collections.reduce((a, c) => a + c.topics.reduce((b, t) => b + t.modules.length, 0), 0);
  const totalQuestions = collections.reduce((a, c) => a + c.topics.reduce((b, t) => b + t.questionCount, 0), 0);

  const catalog = {
    generatedAt: new Date().toISOString(),
    stats: {
      collections: collections.length,
      topics: totalTopics,
      modules: totalModules,
      questions: totalQuestions,
    },
    collections,
  };

  fs.writeFileSync(path.join(OUT_DIR, 'catalog.json'), JSON.stringify(catalog), 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'search-index.json'), JSON.stringify(searchIndex), 'utf8');

  console.log(`Prepared ${totalQuestions} items across ${totalModules} modules (${totalTopics} topics).`);
}

main();
