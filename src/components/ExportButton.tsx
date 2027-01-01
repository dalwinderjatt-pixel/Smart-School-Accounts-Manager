import React, { useState, useRef, useEffect } from 'react';
import { FileSpreadsheet, ChevronDown, FileText } from 'lucide-react';

interface ExportButtonProps {
  onExportExcel: () => void;
  onExportCsv: () => void;
  title?: string;
  className?: string;
}

export default function ExportButton({
  onExportExcel,
  onExportCsv,
  title = 'Export',
  className = ''
}: ExportButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className={`relative inline-block text-left no-print ${className}`} ref={dropdownRef}>
      <button
        type="button"
        id="export-dropdown-button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 px-3 py-2 bg-white text-[#141414] border border-[#141414] text-xs font-bold uppercase tracking-wider hover:bg-[#EAE9E4] transition-colors shadow-[2px_2px_0px_#141414] cursor-pointer"
        title="Export to Excel / CSV"
      >
        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
        <span>{title}</span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-1 w-44 bg-white border-2 border-[#141414] shadow-[4px_4px_0px_#141414] z-50 py-1 font-mono text-xs">
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onExportExcel();
            }}
            className="w-full text-left px-3 py-2 flex items-center gap-2 hover:bg-emerald-50 text-[#141414] transition-colors border-b border-[#141414] border-opacity-10 cursor-pointer font-bold"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
            <div>
              <div className="font-sans font-bold">Excel (.xlsx)</div>
              <div className="text-[10px] text-gray-500 font-normal">Formatted Spreadsheet</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onExportCsv();
            }}
            className="w-full text-left px-3 py-2 flex items-center gap-2 hover:bg-blue-50 text-[#141414] transition-colors cursor-pointer font-bold"
          >
            <FileText className="w-4 h-4 text-blue-600 shrink-0" />
            <div>
              <div className="font-sans font-bold">CSV (.csv)</div>
              <div className="text-[10px] text-gray-500 font-normal">Comma Separated Text</div>
            </div>
          </button>
        </div>
      )}
    </div>
  );
}
