import React, { useEffect, useState } from 'react';
import {
  fetchSchoolProfile,
  getCachedSchoolProfile,
  getPrintSignPrefs,
  PrintSignatureOptions,
  SchoolProfile,
} from '../utils/schoolProfile';
import { formatDateDDMMYYYY, getDayName } from '../utils/dateUtils';

interface RegisterPrintFooterProps {
  forcePreparedBy?: boolean;
  forceAccountant?: boolean;
  forcePrincipal?: boolean;
  reportDate?: string;
}

export default function RegisterPrintFooter({
  forcePreparedBy,
  forceAccountant,
  forcePrincipal,
  reportDate,
}: RegisterPrintFooterProps = {}) {
  const [school, setSchool] = useState<SchoolProfile>(() => getCachedSchoolProfile());
  const [signPrefs, setSignPrefs] = useState<PrintSignatureOptions>(() => getPrintSignPrefs());

  useEffect(() => {
    fetchSchoolProfile().then(setSchool);

    const onProfileUpdate = (e: Event) => {
      const detail = (e as CustomEvent<SchoolProfile>).detail;
      if (detail) setSchool(detail);
    };
    const onSignPrefsUpdate = (e: Event) => {
      const detail = (e as CustomEvent<PrintSignatureOptions>).detail;
      if (detail) setSignPrefs(detail);
    };

    window.addEventListener('school-profile-updated', onProfileUpdate);
    window.addEventListener('print-sign-prefs-updated', onSignPrefsUpdate);
    return () => {
      window.removeEventListener('school-profile-updated', onProfileUpdate);
      window.removeEventListener('print-sign-prefs-updated', onSignPrefsUpdate);
    };
  }, []);

  const showPreparedBy = forcePreparedBy ?? Boolean(signPrefs.includePreparedBy);
  const showAccountant = forceAccountant ?? Boolean(signPrefs.includeAccountant);
  const showPrincipal = forcePrincipal ?? signPrefs.includePrincipal;
  const showManager = signPrefs.includeManager;

  const activeCount = [showPreparedBy, showAccountant, showPrincipal, showManager].filter(Boolean).length;
  const displayPreparedBy =
    signPrefs.preparedByName !== undefined ? signPrefs.preparedByName : '';
  const displayAccountant =
    signPrefs.accountantName !== undefined ? signPrefs.accountantName : school.accountant_name || '';
  const displayPrincipal =
    signPrefs.principalName !== undefined ? signPrefs.principalName : school.principal_name || '';
  const displayManager =
    signPrefs.managerName !== undefined ? signPrefs.managerName : school.manager_name || '';

  const dateObj = reportDate || new Date();
  const formattedDate = formatDateDDMMYYYY(dateObj);
  const dayName = getDayName(dateObj);

  return (
    <div className="print-footer-credit shrink-0">
      {activeCount > 0 && (
        <div
          className={`print-signatures-block flex flex-wrap sm:flex-nowrap items-end gap-4 px-5 md:px-8 pt-7 pb-3 bg-white border-t border-dashed border-[#141414]/35 ${
            activeCount === 1 ? 'justify-end' : 'justify-between'
          }`}
        >
          {showPreparedBy && (
            <div className="flex-1 min-w-[115px] max-w-[210px] text-center">
              <div className="border-t border-[#141414] pt-1 text-[10px] font-bold uppercase tracking-wider text-[#141414]">
                Prepared By
              </div>
              {displayPreparedBy ? (
                <div className="text-[10px] font-semibold text-gray-700 mt-0.5">{displayPreparedBy}</div>
              ) : (
                <div className="text-[9px] text-gray-400 mt-0.5 italic">Name &amp; Sign</div>
              )}
            </div>
          )}
          {showAccountant && (
            <div className="flex-1 min-w-[115px] max-w-[210px] text-center">
              <div className="border-t border-[#141414] pt-1 text-[10px] font-bold uppercase tracking-wider text-[#141414]">
                Accountant Signature
              </div>
              {displayAccountant && (
                <div className="text-[10px] font-semibold text-gray-700 mt-0.5">{displayAccountant}</div>
              )}
            </div>
          )}
          {showPrincipal && (
            <div className="flex-1 min-w-[115px] max-w-[210px] text-center">
              <div className="border-t border-[#141414] pt-1 text-[10px] font-bold uppercase tracking-wider text-[#141414]">
                Principal Signature
              </div>
              {displayPrincipal && (
                <div className="text-[10px] font-semibold text-gray-700 mt-0.5">{displayPrincipal}</div>
              )}
            </div>
          )}
          {showManager && (
            <div className="flex-1 min-w-[115px] max-w-[210px] text-center">
              <div className="border-t border-[#141414] pt-1 text-[10px] font-bold uppercase tracking-wider text-[#141414]">
                Manager Signature
              </div>
              {displayManager && (
                <div className="text-[10px] font-semibold text-gray-700 mt-0.5">{displayManager}</div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-center justify-between py-2 px-4 md:px-6 bg-[#FAF9F5] border-t-2 border-[#141414] text-xs gap-1">
        <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-gray-600">
          <span>Verified Official Register</span>
          <span>•</span>
          <span>{school.name || 'SmartSchool Accounts Manager'}</span>
          <span>•</span>
          <span>Date: {formattedDate} ({dayName})</span>
        </div>
        {signPrefs.includeDevCredit && (
          <div className="font-sans font-medium text-right">
            <span className="text-gray-500 text-[10px] uppercase tracking-wider">Designed and Developed by : </span>
            <span className="font-serif font-bold text-xs text-[#141414]">Mr. Dalwinder Singh</span>
          </div>
        )}
      </div>
    </div>
  );
}
