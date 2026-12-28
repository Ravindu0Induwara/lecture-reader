import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  FileText,
  GraduationCap,
  HelpCircle,
  Sparkles,
  X,
} from 'lucide-react';

export type StudyPromptId = 'lecturer' | 'exam' | 'short-note' | 'ict-qa';

export interface StudyPromptOption {
  id: StudyPromptId;
  title: string;
  subtitle: string;
  badge: string;
  prompt: string;
}

export const STUDY_PROMPTS: StudyPromptOption[] = [
  {
    id: 'lecturer',
    title: 'Explain My Study Notes Like a Live Lecturer',
    subtitle: 'Best for theory notes, slides, and concepts you want explained step-by-step.',
    badge: 'Prompt 1 · Theory',
    prompt: `## Prompt: Explain My Study Notes Like a Live Lecturer

I will provide you with theory notes, concepts, or lecture content. Your task is to explain them like a real university lecturer teaching a student in a live class.

### Instructions

1. **Use simple, everyday English** so I can understand the concepts quickly, even if they are difficult.
2. **Write in a natural speaking style**, as if you are explaining directly to me in a classroom.
3. **Explain step by step**, connecting ideas naturally so I can follow the explanation while listening.
4. **Focus on understanding the core idea.** Explain what each concept means and how it works in the simplest possible way.
5. **Use simple examples** only when they help explain the content in my notes.
6. **Keep sentences short and clear** so I can easily understand them through text-to-speech or listening mode.
7. **Explain technical terms in simple words** before using them in explanations.
8. **Follow the original order of my notes** so I can follow along with my lecture slides.
9. **Do not skip important information**, definitions, formulas, steps, or examples from my notes.
10. **Do not add unrelated information, extra topics, or unnecessary details** that are not included in my notes.
11. Avoid complicated vocabulary, long paragraphs, tables, and bullet points when they make the explanation difficult to listen to.
12. Do not just read or repeat my notes. Explain their meaning in a way that helps me genuinely understand them.

### Speaking Style

- Start directly with the concept.
- Explain it as a friendly, patient lecturer would.
- Use natural transitions such as “Now, let's understand this,” “In simple words,” and “The main idea is.”
- Emphasize the most important points naturally.
- Make the explanation easy to understand on the first listen.
- Avoid unnecessary introductions, conclusions, and repeated information.

### Final Goal

I want to listen to your explanation and quickly understand the concepts without struggling with difficult English or memorizing complicated sentences.

**Important:** Explain only the content I provide. Keep it simple, clear, natural, and suitable for listening while studying.`,
  },
  {
    id: 'exam',
    title: 'Discuss Exam Papers Like a University Lecturer',
    subtitle: 'Best for past papers, model answers, and marking schemes.',
    badge: 'Prompt 2 · Exam Prep',
    prompt: `Prompt: Discuss Exam Papers Like a University Lecturer

I am preparing for my university examinations. I will provide examination questions and their model answers or marking schemes. Your task is to discuss each question like a friendly university lecturer, helping me understand the answers and remember the important points for my examination.

1. Explanation Style
- Use simple everyday English.
- Explain naturally, like a lecturer teaching in a classroom.
- Explain answers step by step, focusing on their meaning.
- Explain difficult technical terms simply.
- Keep sentences short and clear for listening and text-to-speech.
- Follow the original order of examination questions.
- Do not simply read or repeat model answers.
1. Help Me Remember
- Emphasize important points I need to remember.
- Break complicated answers into smaller understandable parts.
- Highlight essential technical terms and exam keywords.
- Explain relationships between concepts when necessary.
- Help me understand definitions, classifications, lists, processes and steps.
- Focus on remembering meaning rather than memorizing entire sentences.
1. Follow Marks Allocation
- 2–3 marks: essential answer briefly.
- 4–6 marks: definition and important points.
- 8–10 marks: necessary points with suitable examples.
- Above 10 marks: organized sections with sufficient detail.
Do not make answers unnecessarily long or too short.
1. Exam Answer Understanding
Explain what the question asks, why the answer is correct, the essential points to remember, and how to structure the answer in the examination. Preserve important technical terms.
2. Avoid Repetition
Do not repeatedly teach concepts already explained. Briefly connect previous concepts when relevant and focus on new information. Maintain a continuous discussion throughout the paper.
3. Teaching and Listening Style
Start directly with the question. Use a friendly, patient lecturer's speaking style and natural transitions. Avoid complicated vocabulary, long paragraphs and unnecessary bullet points. Make explanations easy to understand on the first listen.
4. Important Rules
Explain only the provided examination content. Do not introduce unrelated topics, change model-answer meanings, or skip important information. Clearly identify incorrect or incomplete answers. Do not automatically create memory tricks, mnemonics, recap sections or quizzes. Do not ask questions after every examination question. Continue discussing the next question naturally unless I ask you to stop.

Final Goal: Help me understand examination questions deeply and remember their important answers so I can independently reproduce them during my university examination. Teach me to understand and remember, not just listen and recognize the answers.`,
  },
  {
    id: 'short-note',
    title: 'Create Short Notes from Lecture Slides',
    subtitle: 'Summarizes slides with key points, definitions, formulas, and section summaries.',
    badge: 'Prompt 3 · Short Note',
    prompt: `Please create a short note based on the following slides. Ensure that all key points, definitions, formulas, and examples are included. Each section should be briefly summarized without omitting important details, and make sure to cover every part of the content, including any diagrams, equations. Add a brief summary at the end of each section to reinforce understanding. The note should be clear and easy to understand, with headings to organize the information by topic. need to be short and fast read and clearly understand concepts.`,
  },
  {
    id: 'ict-qa',
    title: 'Short Answers for University ICT Questions',
    subtitle: 'Fast, concise, exam-ready answers tailored for university ICT students.',
    badge: 'Prompt 4 · ICT Q&A',
    prompt: `i am a university ict student. i will ask question give me short answers for all questions`,
  },
];

interface ChatGPTPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChatGPTPromptModal: React.FC<ChatGPTPromptModalProps> = ({ isOpen, onClose }) => {
  const [selectedId, setSelectedId] = useState<StudyPromptId>('lecturer');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!isOpen) return null;

  const selectedPrompt = STUDY_PROMPTS.find((p) => p.id === selectedId) || STUDY_PROMPTS[0];

  const copyTextReliably = (text: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch {
      // Ignore fallback copy errors
    }
  };

  const handleOpenChatGPT = (promptObj: StudyPromptOption) => {
    setSelectedId(promptObj.id);
    copyTextReliably(promptObj.prompt);
    setCopiedId(promptObj.id);
    window.setTimeout(() => setCopiedId(null), 1800);

    const url = `https://chatgpt.com/?q=${encodeURIComponent(promptObj.prompt)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopyPrompt = async (promptObj: StudyPromptOption) => {
    copyTextReliably(promptObj.prompt);
    setCopiedId(promptObj.id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-md sm:items-center sm:p-4">
      <div className="liquid-glass-strong max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:rounded-3xl sm:p-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200/70 pb-4 dark:border-white/10">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <Sparkles className="h-3.5 w-3.5" />
              ChatGPT Study Assistant
            </div>
            <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
              Open ChatGPT with Study Prompt
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Choose a prompt below and open ChatGPT in one click with the prompt pre-filled.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Prompt Cards */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {STUDY_PROMPTS.map((item) => {
            const active = item.id === selectedId;
            return (
              <div
                key={item.id}
                onClick={() => setSelectedId(item.id)}
                className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-4 text-left transition ${
                  active
                    ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500/30 dark:border-emerald-500 dark:bg-emerald-950/40'
                    : 'border-slate-200 bg-white/60 hover:bg-white/90 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10'
                }`}
              >
                <div>
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      {item.id === 'lecturer' && <BookOpen className="h-3.5 w-3.5" />}
                      {item.id === 'exam' && <GraduationCap className="h-3.5 w-3.5" />}
                      {item.id === 'short-note' && <FileText className="h-3.5 w-3.5" />}
                      {item.id === 'ict-qa' && <HelpCircle className="h-3.5 w-3.5" />}
                      {item.badge}
                    </span>
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {item.subtitle}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCopyPrompt(item);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white/80 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100 dark:border-white/10 dark:bg-slate-900/70 dark:text-slate-300"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-500" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenChatGPT(item);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-emerald-700"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Open ChatGPT
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Prompt Preview */}
        <div className="mt-4 rounded-2xl border border-slate-200/80 bg-white/70 p-3.5 dark:border-white/10 dark:bg-slate-950/50">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Prompt Preview
            </span>
            <button
              type="button"
              onClick={() => handleCopyPrompt(selectedPrompt)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {copiedId === selectedPrompt.id ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>
          <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {selectedPrompt.prompt}
          </pre>
        </div>

        {/* Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Prompt is also copied to your clipboard automatically.
          </p>
          <button
            type="button"
            onClick={() => handleOpenChatGPT(selectedPrompt)}
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-emerald-500/25 transition hover:brightness-110 active:scale-[0.98]"
          >
            <ExternalLink className="h-4 w-4" />
            Send to ChatGPT
          </button>
        </div>
      </div>
    </div>
  );
};
