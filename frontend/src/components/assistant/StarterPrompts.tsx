import React from 'react';
import {
  Layers,
  Terminal,
  Boxes,
  Key,
  HelpCircle,
  Sparkles,
  GraduationCap,
  Binary,
  Compass,
  BookOpen,
  Search,
} from 'lucide-react';

interface StarterPromptsProps {
  repoName: string;
  repoType?: string;
  onSelectPrompt: (prompt: string) => void;
  compact?: boolean;
}

export const StarterPrompts: React.FC<StarterPromptsProps> = ({
  repoName,
  repoType,
  onSelectPrompt,
  compact = false,
}) => {
  const isDsa = repoType === 'dsa_collection' || repoName.toLowerCase().includes('dsa');
  const isEdu = repoType === 'educational_resource';

  const dsaPrompts = [
    {
      icon: GraduationCap,
      title: 'Where to Start Learning',
      description: 'Get a beginner-friendly learning sequence based on this repository.',
      prompt: 'From where should I start to learn DSA in Python using this repository?',
    },
    {
      icon: Binary,
      title: 'Topics & Data Structures',
      description: 'Explore all data structures and algorithms covered in this codebase.',
      prompt: 'List all the topics and data structures covered in this repository.',
    },
    {
      icon: Search,
      title: 'Algorithm Implementation',
      description: 'Explain the implementation and complexity of searching or sorting.',
      prompt: 'Explain the implementation and complexity of binary search in this repository.',
    },
    {
      icon: Compass,
      title: 'Dynamic Programming Check',
      description: 'Check what dynamic programming and optimization problems are available.',
      prompt: 'Does this repository contain dynamic programming? What problems are implemented?',
    },
  ];

  const eduPrompts = [
    {
      icon: GraduationCap,
      title: 'Recommended Learning Path',
      description: 'Discover how to progress step-by-step through the topics.',
      prompt: 'From where should I start to learn the concepts in this repository?',
    },
    {
      icon: BookOpen,
      title: 'Topics & Concepts Overview',
      description: 'List all primary modules and instructional tutorials available.',
      prompt: 'What topics and tutorials are covered in this educational repository?',
    },
    {
      icon: Boxes,
      title: 'Practical Exercises',
      description: 'Find guided exercises and practice implementations.',
      prompt: 'What practical exercises or sample implementations should I practice first?',
    },
    {
      icon: Compass,
      title: 'Prerequisites & Foundations',
      description: 'Clarify prerequisite skills before tackling advanced lessons.',
      prompt: 'Which topics are prerequisites for other lessons in this repository?',
    },
  ];

  const softwarePrompts = [
    {
      icon: Layers,
      title: 'Architecture Overview',
      description: 'Explain the high-level architecture and how modules connect.',
      prompt: 'Explain the overall architecture, main modules, and design patterns of this repository.',
    },
    {
      icon: Terminal,
      title: 'Application Entry Point',
      description: 'Find where execution starts and traces the initial flow.',
      prompt: 'Where is the main entry point of this application, and how does initialization work?',
    },
    {
      icon: Boxes,
      title: 'Core Classes & Symbols',
      description: 'Identify primary data structures, models, and classes.',
      prompt: 'What are the core classes and their primary responsibilities in this codebase?',
    },
    {
      icon: Key,
      title: 'Configuration & Settings',
      description: 'Explore environment variables and configuration management.',
      prompt: 'How are configuration settings, environment variables, and external connections handled?',
    },
  ];

  const prompts = isDsa ? dsaPrompts : isEdu ? eduPrompts : softwarePrompts;

  return (
    <div className={compact ? 'py-2 px-1 text-center space-y-4' : 'max-w-2xl mx-auto py-8 px-4 text-center space-y-6'}>
      <div className="space-y-1.5">
        <div className={`inline-flex items-center justify-center ${compact ? 'w-10 h-10 rounded-xl' : 'w-12 h-12 rounded-2xl'} bg-rv-gold/15 dark:bg-rv-gold/25 text-rv-gold mb-0.5`}>
          <Sparkles className={compact ? 'w-5 h-5' : 'w-6 h-6'} />
        </div>
        <h3 className={`${compact ? 'text-sm' : 'text-lg'} font-bold text-rv-brown dark:text-rv-darkText`}>
          Ask RepoVanta about <span className="text-rv-gold">{repoName}</span>
        </h3>
        <p className="text-xs text-rv-brown/70 dark:text-rv-darkMuted max-w-md mx-auto leading-relaxed">
          Get answers grounded strictly in source code with verified citations, line numbers, and file references.
        </p>
      </div>

      <div className={`grid ${compact ? 'grid-cols-1 gap-2' : 'grid-cols-1 sm:grid-cols-2 gap-3'} text-left`}>
        {prompts.map((item, index) => {
          const Icon = item.icon;
          return (
            <button
              key={index}
              onClick={() => onSelectPrompt(item.prompt)}
              className="p-3.5 rounded-xl border border-rv-beige dark:border-rv-darkBorder bg-white/70 dark:bg-rv-darkSurface2/50 hover:border-rv-gold/60 dark:hover:border-rv-gold/60 hover:bg-rv-beige/20 dark:hover:bg-rv-darkSurface transition-all group flex flex-col justify-between text-left shadow-xs hover:shadow-sm"
            >
              <div className="flex items-center gap-2.5 mb-1.5">
                <div className="p-1.5 rounded-lg bg-rv-beige/40 dark:bg-rv-darkSurface text-rv-gold group-hover:scale-105 transition-transform">
                  <Icon className="w-4 h-4" />
                </div>
                <h4 className="text-xs font-bold text-rv-brown dark:text-rv-darkText group-hover:text-rv-gold transition-colors">
                  {item.title}
                </h4>
              </div>
              <p className="text-[11px] text-rv-brown/60 dark:text-rv-darkMuted line-clamp-2 leading-relaxed">
                {item.description}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
};
