import { useCallback, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  addDoc,
  setDoc,
  getDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  Appointment,
  DietItem,
  Doctor,
  EmergencyContact,
  ExtractedMedicine,
  FamilyProfile,
  Medication,
  MedicationSlot,
  Prescription,
  SosAlert,
  getTodayISO,
  formatTimeNowHindi,
} from '../types/health';
import {
  DEFAULT_EMERGENCY_CONTACTS,
  decryptContacts,
  encryptContacts,
  loadLocalEncryptedContacts,
  saveLocalEncryptedContacts,
} from '../lib/encryptedContacts';

export function useFamilyHealth() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [familyProfile, setFamilyProfile] = useState<FamilyProfile | null>(null);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [dietItems, setDietItems] = useState<DietItem[]>([]);
  const [sosAlerts, setSosAlerts] = useState<SosAlert[]>([]);
  const [emergencyContacts, setEmergencyContacts] = useState<EmergencyContact[]>(
    DEFAULT_EMERGENCY_CONTACTS,
  );
  const [seeding, setSeeding] = useState(false);

  // Load locally encrypted emergency contacts immediately (works even before sign-in during an emergency)
  useEffect(() => {
    void loadLocalEncryptedContacts().then((loaded) => {
      if (loaded.length > 0) setEmergencyContacts(loaded);
    });
  }, []);

  // Track Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setFamilyId(null);
        setFamilyProfile(null);
        setMedications([]);
        setDoctors([]);
        setAppointments([]);
        setPrescriptions([]);
        setDietItems([]);
        setSosAlerts([]);
      }
    });
    return unsub;
  }, []);

  // Ensure user profile + family workspace exists on sign-in
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;

    async function initWorkspace(activeUser: User) {
      setLoadingWorkspace(true);
      setAuthError(null);
      const userPath = `users/${activeUser.uid}`;
      const defaultFamId = `fam_${activeUser.uid}`;

      try {
        const userRef = doc(db, 'users', activeUser.uid);
        const userSnap = await getDoc(userRef);

        let targetFamilyId = defaultFamId;
        if (userSnap.exists()) {
          const data = userSnap.data();
          if (typeof data.familyId === 'string' && data.familyId.length > 0) {
            targetFamilyId = data.familyId;
          }
        } else {
          await setDoc(userRef, {
            uid: activeUser.uid,
            displayName: (activeUser.displayName || 'Ravi Vishnoi').slice(0, 100),
            email: (activeUser.email || '').slice(0, 160),
            familyId: targetFamilyId,
            role: 'owner',
            updatedAt: serverTimestamp(),
          });
        }

        const famRef = doc(db, 'families', targetFamilyId);
        const famSnap = await getDoc(famRef);
        if (!famSnap.exists()) {
          await setDoc(famRef, {
            ownerId: activeUser.uid,
            patientName: 'महाराज जी',
            patientAge: '68 वर्ष',
            bloodGroup: 'B+',
            conditions: 'उच्च रक्तचाप (BP), शुगर (Type-2 Diabetes)',
            allergies: 'पेनिसिलिन से एलर्जी',
            address: 'मुख्य निवास, परिवार केयर पता (अपडेट करें)',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          const memberRef = doc(db, 'families', targetFamilyId, 'members', activeUser.uid);
          await setDoc(memberRef, {
            uid: activeUser.uid,
            name: (activeUser.displayName || 'Ravi Vishnoi').slice(0, 100),
            role: 'owner',
            createdAt: serverTimestamp(),
          });
        } else if (famSnap.data().patientName === 'पिताजी (रमेश विश्नोई)') {
          await updateDoc(famRef, {
            patientName: 'महाराज जी',
            updatedAt: serverTimestamp(),
          });
        }

        if (!cancelled) {
          setFamilyId(targetFamilyId);
        }
      } catch (err) {
        if (!cancelled) {
          setAuthError('परिवार डेटाबेस लोड नहीं हो सका। कृपया पुनः प्रयास करें।');
        }
        handleFirestoreError(err, OperationType.WRITE, userPath);
      } finally {
        if (!cancelled) {
          setLoadingWorkspace(false);
        }
      }
    }

    void initWorkspace(user);
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Real-time Firestore listeners gated on authReady && user && familyId
  useEffect(() => {
    if (!authReady || !user || !familyId) return;

    const famPath = `families/${familyId}`;
    const unsubFamily = onSnapshot(
      doc(db, 'families', familyId),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as FamilyProfile;
          setFamilyProfile(data);
          if (data.emergencyContactsEncrypted) {
            void decryptContacts(data.emergencyContactsEncrypted, familyId).then((decoded) => {
              if (decoded && decoded.length > 0) {
                setEmergencyContacts(decoded);
                void saveLocalEncryptedContacts(decoded);
              }
            });
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, famPath),
    );

    const medPath = `families/${familyId}/medications`;
    const unsubMeds = onSnapshot(
      query(collection(db, medPath), where('familyId', '==', familyId), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Medication, 'id'>) }));
        list.sort((a, b) => a.time.localeCompare(b.time));
        setMedications(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, medPath),
    );

    const docPath = `families/${familyId}/doctors`;
    const unsubDocs = onSnapshot(
      query(collection(db, docPath), where('familyId', '==', familyId), limit(40)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Doctor, 'id'>) }));
        setDoctors(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, docPath),
    );

    const apptPath = `families/${familyId}/appointments`;
    const unsubAppts = onSnapshot(
      query(collection(db, apptPath), where('familyId', '==', familyId), limit(40)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Appointment, 'id'>) }));
        list.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
        setAppointments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, apptPath),
    );

    const rxPath = `families/${familyId}/prescriptions`;
    const unsubRx = onSnapshot(
      query(collection(db, rxPath), where('familyId', '==', familyId), limit(30)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Prescription, 'id'>) }));
        setPrescriptions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, rxPath),
    );

    const dietPath = `families/${familyId}/dietItems`;
    const unsubDiet = onSnapshot(
      query(collection(db, dietPath), where('familyId', '==', familyId), limit(40)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DietItem, 'id'>) }));
        setDietItems(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, dietPath),
    );

    const sosPath = `families/${familyId}/sosAlerts`;
    const unsubSos = onSnapshot(
      query(collection(db, sosPath), where('familyId', '==', familyId), limit(30)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SosAlert, 'id'>) }));
        list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setSosAlerts(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, sosPath),
    );

    return () => {
      unsubFamily();
      unsubMeds();
      unsubDocs();
      unsubAppts();
      unsubRx();
      unsubDiet();
      unsubSos();
    };
  }, [authReady, user, familyId]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch {
          setAuthError('ब्राउज़र ने साइन-इन पॉपअप रोक दिया है। कृपया पॉपअप अनुमति दें और दोबारा दबाएं।');
          return;
        }
      }
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setAuthError(
          `यह डोमेन (${host}) Firebase Authorized domains में जुड़ा नहीं है। कृपया इसे Firebase → Authentication → Settings → Authorized domains में जोड़ें।`,
        );
        return;
      }
      if (code === 'auth/network-request-failed') {
        setAuthError('इंटरनेट कनेक्शन कमजोर है। कृपया नेटवर्क जांचकर दोबारा प्रयास करें।');
        return;
      }
      const fallbackMsg = err instanceof Error ? err.message : '';
      setAuthError(
        code
          ? `Google साइन-इन पूरा नहीं हो सका (${code})। कृपया पुनः प्रयास करें।`
          : fallbackMsg
            ? `Google साइन-इन पूरा नहीं हो सका: ${fallbackMsg}`
            : 'Google साइन-इन पूरा नहीं हो सका। कृपया पुनः प्रयास करें।',
      );
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  // Explicitly triggered sample setup (<= 10 docs) for quick onboarding
  const seedStarterPlan = useCallback(async () => {
    if (!user || !familyId || seeding) return;
    setSeeding(true);
    try {
      const medPath = `families/${familyId}/medications`;
      const starterMeds: Array<{
        name: string;
        hindiLabel: string;
        dose: string;
        slot: MedicationSlot;
        time: string;
        foodInstruction: string;
      }> = [
        {
          name: 'Telmisartan 40mg',
          hindiLabel: 'बीपी (रक्तचाप) की गोली',
          dose: '1 गोली',
          slot: 'morning',
          time: '08:00',
          foodInstruction: 'नाश्ते के बाद',
        },
        {
          name: 'Metformin 500mg',
          hindiLabel: 'शुगर की गोली (दोपहर)',
          dose: '1 गोली',
          slot: 'afternoon',
          time: '13:30',
          foodInstruction: 'दोपहर के खाने के बाद',
        },
        {
          name: 'Atorvastatin 10mg',
          hindiLabel: 'कोलेस्ट्रॉल व हृदय की गोली',
          dose: '1 गोली',
          slot: 'night',
          time: '21:00',
          foodInstruction: 'रात के खाने के बाद',
        },
      ];

      for (const m of starterMeds) {
        await addDoc(collection(db, medPath), {
          familyId,
          ...m,
          active: true,
          takenTodayDate: '',
          takenAtText: '',
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const docPath = `families/${familyId}/doctors`;
      await addDoc(collection(db, docPath), {
        familyId,
        name: 'डॉ. राजेश शर्मा',
        specialty: 'हृदय एवं फिजिशियन विशेषज्ञ',
        phone: '+91 9810012345',
        clinic: 'सिटी केयर क्लिनिक, मेन रोड',
        notes: 'बीपी व शुगर की नियमित जांच हर महीने',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const nextWeek = new Date();
      nextWeek.setDate(nextWeek.getDate() + 5);
      const apptDate = nextWeek.toISOString().slice(0, 10);

      await addDoc(collection(db, `families/${familyId}/appointments`), {
        familyId,
        doctorName: 'डॉ. राजेश शर्मा',
        specialty: 'हृदय एवं फिजिशियन विशेषज्ञ',
        date: apptDate,
        time: '11:00',
        reason: 'महीने की बीपी व शुगर रिपोर्ट समीक्षा',
        status: 'upcoming',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const dietPath = `families/${familyId}/dietItems`;
      const starterDiet = [
        { label: 'कम नमक वाला घर का सादा भोजन लें', type: 'recommended' },
        { label: 'तला-भुना और मीठा खाना बिल्कुल न खाएं', type: 'avoid' },
        { label: 'दिन भर में गुनगुना पानी कम से कम 8 गिलास पिएं', type: 'recommended' },
      ];
      for (const d of starterDiet) {
        await addDoc(collection(db, dietPath), {
          familyId,
          label: d.label,
          type: d.type,
          todayStatus: 'pending',
          statusDate: getTodayISO(),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `families/${familyId}`);
    } finally {
      setSeeding(false);
    }
  }, [user, familyId, seeding]);

  const toggleMedicationTaken = useCallback(
    async (med: Medication, markTaken: boolean) => {
      if (!familyId) return;
      const path = `families/${familyId}/medications/${med.id}`;
      try {
        await updateDoc(doc(db, path), {
          takenTodayDate: markTaken ? getTodayISO() : '',
          takenAtText: markTaken ? formatTimeNowHindi() : '',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [familyId],
  );

  const addMedication = useCallback(
    async (input: {
      name: string;
      hindiLabel: string;
      dose: string;
      slot: MedicationSlot;
      time: string;
      foodInstruction: string;
    }) => {
      if (!user || !familyId) return;
      const path = `families/${familyId}/medications`;
      try {
        await addDoc(collection(db, path), {
          familyId,
          name: input.name.trim().slice(0, 120),
          hindiLabel: input.hindiLabel.trim().slice(0, 160),
          dose: input.dose.trim().slice(0, 60),
          slot: input.slot,
          time: input.time,
          foodInstruction: input.foodInstruction.trim().slice(0, 120),
          active: true,
          takenTodayDate: '',
          takenAtText: '',
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, familyId],
  );

  const deleteMedication = useCallback(
    async (id: string) => {
      if (!familyId) return;
      const path = `families/${familyId}/medications/${id}`;
      try {
        await deleteDoc(doc(db, path));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [familyId],
  );

  const addDoctor = useCallback(
    async (input: { name: string; specialty: string; phone: string; clinic: string; notes: string }) => {
      if (!user || !familyId) return;
      const path = `families/${familyId}/doctors`;
      try {
        await addDoc(collection(db, path), {
          familyId,
          name: input.name.trim().slice(0, 120),
          specialty: input.specialty.trim().slice(0, 100),
          phone: input.phone.trim().slice(0, 30),
          clinic: input.clinic.trim().slice(0, 160),
          notes: input.notes.trim().slice(0, 300),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, familyId],
  );

  const addAppointment = useCallback(
    async (input: {
      doctorName: string;
      specialty: string;
      date: string;
      time: string;
      reason: string;
    }) => {
      if (!user || !familyId) return;
      const path = `families/${familyId}/appointments`;
      try {
        await addDoc(collection(db, path), {
          familyId,
          doctorName: input.doctorName.trim().slice(0, 120),
          specialty: input.specialty.trim().slice(0, 100),
          date: input.date,
          time: input.time,
          reason: input.reason.trim().slice(0, 200),
          status: 'upcoming',
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, familyId],
  );

  const updateAppointmentStatus = useCallback(
    async (id: string, status: 'upcoming' | 'completed' | 'cancelled') => {
      if (!familyId) return;
      const path = `families/${familyId}/appointments/${id}`;
      try {
        await updateDoc(doc(db, path), {
          status,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [familyId],
  );

  const savePendingPrescription = useCallback(
    async (input: {
      title: string;
      doctorName: string;
      notes: string;
      extractedMedicines: ExtractedMedicine[];
      dietRestrictions: string[];
    }) => {
      if (!user || !familyId) return;
      const path = `families/${familyId}/prescriptions`;
      try {
        await addDoc(collection(db, path), {
          familyId,
          title: input.title.trim().slice(0, 140) || 'नया प्रिस्क्रिप्शन',
          doctorName: input.doctorName.trim().slice(0, 120),
          notes: input.notes.trim().slice(0, 500),
          status: 'pending_verification',
          extractedMedicines: input.extractedMedicines.slice(0, 15),
          dietRestrictions: input.dietRestrictions.slice(0, 10),
          uploadedBy: user.uid,
          reviewedByName: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, familyId],
  );

  const updatePendingPrescription = useCallback(
    async (
      rxId: string,
      updates: {
        notes: string;
        extractedMedicines: ExtractedMedicine[];
        dietRestrictions: string[];
        reviewedByName: string;
      },
    ) => {
      if (!familyId) return;
      const rxPath = `families/${familyId}/prescriptions/${rxId}`;
      try {
        await updateDoc(doc(db, rxPath), {
          notes: updates.notes.slice(0, 500),
          extractedMedicines: updates.extractedMedicines.slice(0, 15),
          dietRestrictions: updates.dietRestrictions.slice(0, 10),
          reviewedByName: updates.reviewedByName.slice(0, 100),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, rxPath);
      }
    },
    [familyId],
  );

  const verifyPrescription = useCallback(
    async (rx: Prescription, action: 'approved' | 'rejected', reviewerName: string) => {
      if (!user || !familyId) return;
      const rxPath = `families/${familyId}/prescriptions/${rx.id}`;
      try {
        await updateDoc(doc(db, rxPath), {
          status: action,
          reviewedByName: reviewerName.slice(0, 100),
          updatedAt: serverTimestamp(),
        });

        if (action === 'approved') {
          const medPath = `families/${familyId}/medications`;
          for (const m of rx.extractedMedicines.slice(0, 15)) {
            const safeTime = /^[0-2][0-9]:[0-5][0-9]$/.test(m.time) ? m.time : '08:00';
            const safeSlot: MedicationSlot = ['morning', 'afternoon', 'evening', 'night'].includes(
              m.slot,
            )
              ? m.slot
              : 'morning';
            await addDoc(collection(db, medPath), {
              familyId,
              name: (m.name || 'दवाई').slice(0, 120),
              hindiLabel: (m.hindiLabel || '').slice(0, 160),
              dose: (m.dose || '1 गोली').slice(0, 60),
              slot: safeSlot,
              time: safeTime,
              foodInstruction: (m.foodInstruction || 'डॉक्टर अनुसार').slice(0, 120),
              active: true,
              takenTodayDate: '',
              takenAtText: '',
              createdBy: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          const dietPath = `families/${familyId}/dietItems`;
          for (const r of rx.dietRestrictions.slice(0, 10)) {
            if (r.trim()) {
              await addDoc(collection(db, dietPath), {
                familyId,
                label: r.trim().slice(0, 160),
                type: 'avoid',
                todayStatus: 'pending',
                statusDate: getTodayISO(),
                createdBy: user.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, rxPath);
      }
    },
    [user, familyId],
  );

  const addDietItem = useCallback(
    async (label: string, type: 'recommended' | 'avoid') => {
      if (!user || !familyId) return;
      const path = `families/${familyId}/dietItems`;
      try {
        await addDoc(collection(db, path), {
          familyId,
          label: label.trim().slice(0, 160),
          type,
          todayStatus: 'pending',
          statusDate: getTodayISO(),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, familyId],
  );

  const setDietStatus = useCallback(
    async (item: DietItem, status: 'yes' | 'no') => {
      if (!familyId) return;
      const path = `families/${familyId}/dietItems/${item.id}`;
      try {
        await updateDoc(doc(db, path), {
          todayStatus: status,
          statusDate: getTodayISO(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [familyId],
  );

  const createSosAlert = useCallback(
    async (input: {
      triggerSource: 'button' | 'voice';
      locationText: string;
      mapsUrl: string;
      note: string;
    }) => {
      if (!user || !familyId) return;
      const path = `families/${familyId}/sosAlerts`;
      const medicalSummary = `रक्त समूह: ${familyProfile?.bloodGroup || 'B+'} | रोग: ${
        familyProfile?.conditions || 'उपलब्ध नहीं'
      } | एलर्जी: ${familyProfile?.allergies || 'कोई नहीं'}`.slice(0, 300);

      try {
        await addDoc(collection(db, path), {
          familyId,
          triggeredBy: user.uid,
          triggerSource: input.triggerSource,
          status: 'active',
          locationText: input.locationText.slice(0, 200),
          mapsUrl: input.mapsUrl.slice(0, 240),
          medicalSummary,
          note: input.note.slice(0, 240),
          acknowledgedByName: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, familyId, familyProfile],
  );

  const updateSosStatus = useCallback(
    async (alert: SosAlert, status: 'acknowledged' | 'resolved', actorName: string) => {
      if (!familyId) return;
      const path = `families/${familyId}/sosAlerts/${alert.id}`;
      try {
        await updateDoc(doc(db, path), {
          status,
          acknowledgedByName: actorName.slice(0, 100),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [familyId],
  );

  const updateFamilyProfile = useCallback(
    async (input: Partial<Omit<FamilyProfile, 'ownerId'>>) => {
      if (!familyId || !familyProfile) return;
      const path = `families/${familyId}`;
      try {
        await updateDoc(doc(db, path), {
          patientName: (input.patientName ?? familyProfile.patientName).slice(0, 100),
          patientAge: (input.patientAge ?? familyProfile.patientAge ?? '').slice(0, 10),
          bloodGroup: (input.bloodGroup ?? familyProfile.bloodGroup).slice(0, 12),
          conditions: (input.conditions ?? familyProfile.conditions).slice(0, 300),
          allergies: (input.allergies ?? familyProfile.allergies).slice(0, 200),
          address: (input.address ?? familyProfile.address ?? '').slice(0, 240),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [familyId, familyProfile],
  );

  const saveEmergencyContacts = useCallback(
    async (nextContacts: EmergencyContact[]) => {
      const cleaned = nextContacts
        .map((c) => ({
          id: c.id,
          name: c.name.trim().slice(0, 80),
          hindiRole: c.hindiRole.trim().slice(0, 80),
          phone: c.phone.trim().slice(0, 30),
          dial: c.phone.replace(/[^\d+]/g, '').slice(0, 24),
          priority: c.priority,
        }))
        .filter((c) => c.name && c.phone);

      setEmergencyContacts(cleaned);
      await saveLocalEncryptedContacts(cleaned);

      if (familyId && user) {
        const path = `families/${familyId}`;
        try {
          const encryptedPayload = await encryptContacts(cleaned, familyId);
          await updateDoc(doc(db, path), {
            emergencyContactsEncrypted: encryptedPayload.slice(0, 8000),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }
    },
    [familyId, user],
  );

  return {
    user,
    authReady,
    authError,
    familyId,
    loadingWorkspace,
    seeding,
    familyProfile,
    medications,
    doctors,
    appointments,
    prescriptions,
    dietItems,
    sosAlerts,
    emergencyContacts,
    signInWithGoogle,
    logout,
    seedStarterPlan,
    toggleMedicationTaken,
    addMedication,
    deleteMedication,
    addDoctor,
    addAppointment,
    updateAppointmentStatus,
    savePendingPrescription,
    updatePendingPrescription,
    verifyPrescription,
    addDietItem,
    setDietStatus,
    createSosAlert,
    updateSosStatus,
    updateFamilyProfile,
    saveEmergencyContacts,
  };
}
