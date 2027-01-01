import React, { useEffect, useState } from 'react';
import {
  fetchSchoolProfile,
  getCachedSchoolProfile,
  SchoolProfile,
} from '../utils/schoolProfile';

export default function SchoolNameLabel({ fallback = 'SmartSchool Accounts Manager' }: { fallback?: string }) {
  const [name, setName] = useState(() => getCachedSchoolProfile().name || fallback);

  useEffect(() => {
    fetchSchoolProfile().then(p => {
      if (p?.name) setName(p.name);
    });
    const onUpdate = (e: Event) => {
      const detail = (e as CustomEvent<SchoolProfile>).detail;
      if (detail?.name) setName(detail.name);
    };
    window.addEventListener('school-profile-updated', onUpdate);
    return () => window.removeEventListener('school-profile-updated', onUpdate);
  }, []);

  return <span data-school-name-header>{name}</span>;
}
