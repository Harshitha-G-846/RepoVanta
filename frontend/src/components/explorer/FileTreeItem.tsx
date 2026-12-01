import React, { useState } from 'react';
import { 
  Folder, 
  FolderOpen, 
  FileCode, 
  FileText, 
  ChevronRight, 
  ChevronDown,
  FileJson,
  FileSpreadsheet,
  Settings,
  Code
} from 'lucide-react';
import { TreeNode } from '../../types';

interface FileTreeItemProps {
  node: TreeNode;
  selectedPath: string | null;
  onSelectFile: (path: string) => void;
  searchTerm?: string;
}

export const FileTreeItem: React.FC<FileTreeItemProps> = ({
  node,
  selectedPath,
  onSelectFile,
  searchTerm = '',
}) => {
  // Auto-expand folder if a search term is present, else default closed unless root
  const [isOpen, setIsOpen] = useState(false);

  const isDirectory = node.type === 'directory';
  const isSelected = selectedPath === node.path;

  // Filter check
  const matchesSearch = (n: TreeNode, term: string): boolean => {
    if (!term) return true;
    if (n.name.toLowerCase().includes(term.toLowerCase())) return true;
    if (n.children) {
      return n.children.some((child) => matchesSearch(child, term));
    }
    return false;
  };

  if (searchTerm && !matchesSearch(node, searchTerm)) {
    return null;
  }

  const getFileIcon = (fileName: string, fileType?: string) => {
    if (fileName.endsWith('.py') || fileName.endsWith('.pyi')) {
      return <FileCode className="w-4 h-4 text-rv-gold flex-shrink-0" />;
    }
    if (fileName.endsWith('.json')) {
      return <FileJson className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />;
    }
    if (fileName.endsWith('.md') || fileName.endsWith('.txt') || fileName.endsWith('.rst')) {
      return <FileText className="w-4 h-4 text-rv-rose flex-shrink-0" />;
    }
    if (fileName.endsWith('.toml') || fileName.endsWith('.yaml') || fileName.endsWith('.yml') || fileName.endsWith('.ini')) {
      return <Settings className="w-4 h-4 text-rv-brown/60 dark:text-rv-darkMuted flex-shrink-0" />;
    }
    return <Code className="w-4 h-4 text-rv-brown/50 dark:text-rv-darkMuted flex-shrink-0" />;
  };

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDirectory) {
      setIsOpen(!isOpen);
    } else {
      onSelectFile(node.path);
    }
  };

  return (
    <div className="select-none text-xs">
      <div
        onClick={handleClick}
        className={`group flex items-center gap-1.5 px-2 py-1.5 rounded-md cursor-pointer transition-colors ${
          isSelected
            ? 'bg-rv-gold text-rv-ivory font-semibold shadow-xs'
            : 'hover:bg-rv-beige/50 dark:hover:bg-rv-darkSurface2 text-rv-brown dark:text-rv-darkText'
        }`}
      >
        {isDirectory ? (
          <span className="p-0.5 text-rv-brown/60 dark:text-rv-darkMuted group-hover:text-rv-gold transition-colors">
            {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </span>
        ) : (
          <span className="w-3.5" /> // spacing offset
        )}

        {isDirectory ? (
          isOpen ? (
            <FolderOpen className="w-4 h-4 text-rv-gold flex-shrink-0" />
          ) : (
            <Folder className="w-4 h-4 text-rv-gold/80 flex-shrink-0" />
          )
        ) : (
          getFileIcon(node.name, node.file_type)
        )}

        <span className="truncate flex-1 font-mono text-[12px]">{node.name}</span>

        {!isDirectory && node.line_count !== undefined && (
          <span 
            className={`text-[10px] font-mono px-1 rounded ${
              isSelected 
                ? 'text-rv-ivory/80' 
                : 'text-rv-brown/40 dark:text-rv-darkMuted group-hover:text-rv-brown/70'
            }`}
          >
            {node.line_count}L
          </span>
        )}
      </div>

      {isDirectory && isOpen && node.children && (
        <div className="pl-3.5 ml-1.5 border-l border-rv-beige/70 dark:border-rv-darkBorder space-y-0.5 mt-0.5">
          {node.children.map((child) => (
            <FileTreeItem
              key={child.path}
              node={child}
              selectedPath={selectedPath}
              onSelectFile={onSelectFile}
              searchTerm={searchTerm}
            />
          ))}
        </div>
      )}
    </div>
  );
};
