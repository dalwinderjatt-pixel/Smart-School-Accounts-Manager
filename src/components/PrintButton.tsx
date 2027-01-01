import React, { useState } from 'react';
import { Printer } from 'lucide-react';
import PrintModal from './PrintModal';

interface PrintButtonProps {
  title: string;
  subtitle?: string;
  elementId?: string;
  fileName?: string;
  className?: string;
  reportDate?: string;
  defaultSignatures?: {
    includePreparedBy?: boolean;
    includeAccountant?: boolean;
    includePrincipal?: boolean;
    includeManager?: boolean;
  };
}

export default function PrintButton({
  title,
  subtitle,
  elementId = 'print-area',
  fileName,
  className = "bg-[#141414] px-4 py-2 text-xs font-bold uppercase tracking-widest text-white hover:opacity-90 flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs active:translate-y-0.5 transition-all",
  reportDate,
  defaultSignatures,
}: PrintButtonProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsModalOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={className}
        title="Open Print Preview & Signature Options (प्रिंट प्रीव्यू और हस्ताक्षर विकल्प)"
      >
        <Printer className="w-3.5 h-3.5" />
        <span>Print / Preview</span>
      </button>

      <PrintModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={title}
        subtitle={subtitle}
        elementId={elementId}
        fileName={fileName || title.toLowerCase().replace(/[^a-z0-9]/g, '-')}
        reportDate={reportDate}
        defaultSignatures={defaultSignatures}
      />
    </>
  );
}
