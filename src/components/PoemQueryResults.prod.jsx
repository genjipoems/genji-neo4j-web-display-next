'use client'
import React, { useState, useEffect } from 'react';
import styles from '../styles/pages/poemDisplay.module.css';
import FavButton from '../components/FavButton.prod';
import ContributorView from '../components/ContributorView.prod';
import DiscussionArea from '../components/DiscussionArea.prod';
import NotesArea from './NotesArea.prod.jsx';
import FormatContent from './FormatText.prod'
import TransSubmit from '../components/TranslationSubmit.prod';
import TransDisplay from '../components/TranslationDisplay.prod'
import PoemNavigation from './PoemNavigation.prod';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheckCircle, faCircle, faInfoCircle } from '@fortawesome/free-solid-svg-icons';
import EditableField, {DeleteButton} from './EditableField.prod';
import { useIsAdmin } from '../hooks/useAuth';
import { updateScalarField } from './PoemEditApi.prod';

function FormatTime(dtObj) {
    if (!dtObj) {
        return { year: 'N/A', monthdate: 'N/A' };
    }
    
    try {
        // deal with neo4j date time object
        const year = dtObj.year?.low || dtObj.year || new Date().getFullYear();
        const month = dtObj.month?.low || dtObj.month || 1;
        const day = dtObj.day?.low || dtObj.day || 1;
        

        const formattedMonth = month.toString().padStart(2, '0');
        const formattedDay = day.toString().padStart(2, '0');
        const monthdate = `${formattedMonth}.${formattedDay}`;
        
        return {
            year: year.toString(),
            monthdate: monthdate
        };
    } catch (error) {
        console.error('Error formatting time:', error);
        return { year: 'Invalid', monthdate: 'Invalid' };
    }
}

// New rows have a shape the page can't predict, so refetch instead of patching state
const EvidenceDropdown = ({ content, evidence }) => {
    const [isExpanded, setIsExpanded] = useState(false);

    if (!evidence) {
        return (
            <div className={styles.evidenceContent}>
                {typeof content === 'string' ? (
                    <FormatContent content={content} />
                ) : (
                    content
                )}
            </div>
        );
    }

    return (
        <div className={styles.evidenceDropdown}>
            <div 
                className={styles.evidenceContent}
            >
                {typeof content === 'string' ? (
                    <FormatContent content={content} />
                ) : (
                    content
                )}
                <span className={`${styles.evidenceToggle} ${isExpanded ? styles.evidenceToggleExpanded : ''}`} onClick={() => setIsExpanded(!isExpanded)}>
                    ▼
                </span>
            </div>
            <div className={`${styles.evidencePanel} ${isExpanded ? styles.evidencePanelExpanded : ''}`}>
                {typeof evidence === 'string' ? (
                    <FormatContent content={evidence} />
                ) : (
                    evidence
                )}
            </div>
        </div>
    );
};

function normalizeRecipientData(arr) {
    // expected: [{ name, evidence }, ...]
    if (!Array.isArray(arr)) return [];
    return arr
        .map((x) => {
            if (x && typeof x === "object" && !Array.isArray(x)) {
                const name = (x.name ?? "").toString().trim();
                const evidence = (x.evidence ?? "").toString().trim() || "";
                return name ? { name, evidence } : null;
            }
            return null;
        })
        .filter(Boolean);
}

function evidenceForName(name, dataArr) {
    if (!name) return "";
    const nm = name.toString().trim();
    if (!nm) return "";

    const normalized = normalizeRecipientData(dataArr);
    return normalized.find((x) => x.name === nm)?.evidence || "";
}

function dataBySlot(slotNames, backendData) {
    const dataMap = new Map();

    if (Array.isArray(backendData)) {
        for (const item of backendData) {
            if (item && typeof item === "object" && !Array.isArray(item)) {
                const name = (item.name ?? "").toString().trim()
                if (name) dataMap.set(name, item);
                continue
            }

            if (Array.isArray(item)) {
                const name = (item[0] ?? "").toString().trim()
                if (name) {
                    dataMap.set(name, 
                        { name: item[0] ?? "",
                        evidence: item[1] ?? "",
                    });
                }
            }
        }
    }
    return (slotNames || []).map((n) => {
        const key = (n ?? "").toString().trim();
        return key ? (dataMap.get(key) ?? "") : "";
    });
}

const toEditorHtml = (t) => {
    const s = String(t ?? '');
    if (!s) return '';
    if (/<\/?[a-z][\s\S]*>/i.test(s)) return s; // already HTML
    const esc = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `<p>${esc.replace(/\n/g, '<br>')}</p>`;
};

const PoemDisplay = ({ poemData }) => {
    const { isAdmin, isLoading } = useIsAdmin();
    const [availableCharacters, setAvailableCharacters] = useState([]);
    const [availablePlaces, setAvailablePlaces] = useState([]);
    const [poemState, setPoemState] = useState({
        speaker: [],
        addressee: [],
        JPRM: [],
        trans: {},
        source: [],
        relWithEvidence: [],
        tag: [],
        isLoading: true,
        poemId: "",
        proxy: "",
        narrativeContext: "",
        paraphrase: "",
        handwritingDescription: "",
        paperMediumType: "",
        deliveryStyle: "",
        season: "",
        kigo: [],
        pt: [],
        pw: [],
        messenger: "",
        age: "",
        repCharacter: "",
        placeOfComp: "",
        placeOfReceipt: "",
        spoken: "",
        written: "",
        season_evidence: "",
        placeOfComp_evidence: "",
        placeOfReceipt_evidence: "",
        groupPoems: [],
        replyPoems: [],
        repliesToThis: [],
        furtherReadings: [],
        spoken_or_written_evidence: "",
        complete: "",
        last_updated: "",
        otherTranslations: [],
        otherRecipients: [],
        unintendedRecipients: [],
        groupParticipants: [],
        otherRecipientData: [],
        unintendedRecipientData: [],
        groupParticipantData: []
    });

    const chapter = poemData.chapterNum;
    const number = poemData.poemNum;
    const numStr = number.toString().padStart(2, '0');
    
    const chapterNames = {
        '1':'Kiritsubo 桐壺','2':'Hahakigi 帚木','3':'Utsusemi 空蝉','4':'Yūgao 夕顔',
        '5':'Wakamurasaki 若紫','6':'Suetsumuhana 末摘花','7':'Momiji no Ga 紅葉賀',
        '8':'Hana no En 花宴','9':'Aoi 葵','10':'Sakaki 榊','11':'Hana Chiru Sato 花散里',
        '12':'Suma 須磨','13':'Akashi 明石','14':'Miotsukushi 澪標','15':'Yomogiu 蓬生',
        '16':'Sekiya 関屋','17':'E Awase 絵合','18':'Matsukaze 松風','19':'Usugumo 薄雲',
        '20':'Asagao 朝顔','21':'Otome 乙女','22':'Tamakazura 玉鬘','23':'Hatsune 初音',
        '24':'Kochō 胡蝶','25':'Hotaru 螢','26':'Tokonatsu 常夏','27':'Kagaribi 篝火',
        '28':'Nowaki 野分','29':'Miyuki 行幸','30':'Fujibakama 藤袴','31':'Makibashira 真木柱',
        '32':'Umegae 梅枝','33':'Fuji no Uraba 藤裏葉','34':'Wakana: Jō 若菜上',
        '35':'Wakana: Ge 若菜下','36':'Kashiwagi 柏木','37':'Yokobue 横笛','38':'Suzumushi 鈴虫',
        '39':'Yūgiri 夕霧','40':'Minori 御法','41':'Maboroshi 幻','42':'Niou Miya 匂宮',
        '43':'Kōbai 紅梅','44':'Takekawa 竹河','45':'Hashihime 橋姫','46':'Shii ga Moto 椎本',
        '47':'Agemaki 総角','48':'Sawarabi 早蕨','49':'Yadorigi 宿木','50':'Azumaya 東屋',
        '51':'Ukifune 浮舟','52':'Kagerō 蜻蛉','53':'Tenarai 手習','54':'Yume no Ukihashi 夢浮橋'
    };
    
    const chapter_name = chapterNames[chapter];
    
    const reloadPoem = () => { clearPoemCache(); setRefreshTrigger(v => v + 1); };

    const [availableSources, setAvailableSources] = useState([]);
    const [availablePeople, setAvailablePeople] = useState([]);
    const [newTransFor, setNewTransFor] = useState(null);

    useEffect(() => {
        if (!isAdmin) return;
        fetch('/api/poems/edit_poem/edit_sources')
            .then(res => res.json())
            .then(list => setAvailableSources(Array.isArray(list) ? list : []))
            .catch(() => setAvailableSources([]));
    }, [isAdmin]);

    useEffect(() => {
        if (!isAdmin) return;
        fetch('/api/poems/edit_poem/edit_people')
            .then(res => res.json())
            .then(list => setAvailablePeople(Array.isArray(list) ? list : []))
            .catch(() => setAvailablePeople([]));
    }, [isAdmin]);

    const removeTranslation = async (name) => {
        const result = await updateScalarField(poemState.poemId, 'deleteTranslation', null, { translator: name });
        saveTranslation(name, '');                  // removes the card
        if (result?.translatorDeleted) loadTranslators();   // removes them from the dropdown
    };

    const RecipientSlots = ({ title, names, data }) => {
        const slots = names.map((_, i) => i);

        const hasAny = Array.isArray(names) && names.some((n) => (n ?? "").toString().trim());
        if(!hasAny) return null;

        return (
            <div className={styles.detailItem}>
                <h3>{title}</h3>

                {slots.map((i) => {
                    const rawName = (names?.[i] ?? "").toString().trim();
                    if (!rawName) return null;

                    const ev = evidenceForName(rawName, data);

                    return (
                        <div key={`${title}-slot-${i}`} className={styles.recipientItem}>
                            <div className={styles.withEvidence}>
                                <EvidenceDropdown
                                    content={rawName}
                                    evidence={ev}
                                    />
                            </div>
                            </div>
                    )
                })}
            </div>
        )
    }

    const [expandedPanels, setExpandedPanels] = useState({
        summary: false,
        context: false,
        commentary: false,
        details: false,
        notes: false,
        discussion: false
    });
    
    const togglePanel = (panelName) => {
        setExpandedPanels(prev => ({
            ...prev,
            [panelName]: !prev[panelName]
        }));
    };

    const formatAuthorName = (fullName) => {
        if (!fullName) return '';
        const nameParts = fullName.trim().split(' ');
        const firstName = nameParts[0];
        const lastName = nameParts.slice(1).join(' ');
        return `${lastName}, ${firstName}`;
    };

    // check cache
    // refreshTrigger is used to trigger a refresh of the poem data
    const [refreshTrigger, setRefreshTrigger] = useState(0);

    useEffect(() => {
        if (!isAdmin) return;

        fetch('/api/poems/edit_characters')
            .then(res => res.json())
            .then(characters => {
                setAvailableCharacters(characters);
            })
            .catch(err => {
                console.error('Error loading characters:', err);
                setAvailableCharacters([]);
            });
    }, [isAdmin]);
    useEffect(() => {
        if (!isAdmin) return;

        fetch('/api/poems/edit_places')
            .then(res => res.json())
            .then(places => {
                setAvailablePlaces(places);
            })
            .catch(err => {
                console.error('Error loading places:', err);
                setAvailablePlaces([]);
            });
    }, [isAdmin]);

    useEffect(() => {
        const fetchPoemData = async () => {
            try {
                setPoemState(prev => ({...prev, isLoading: true}));
                
                const cacheKey = `poem_${chapter}_${number}`;
                const cacheTimeKey = `poem_${chapter}_${number}_time`;
                
                const cachedPoem = localStorage.getItem(cacheKey);
                const cachedTime = localStorage.getItem(cacheTimeKey);
                
                const now = Date.now();
                const expirationTime = 3600000;

                if (cachedPoem && cachedTime && (now - parseInt(cachedTime, 10)) < expirationTime) {
                    const poemData = JSON.parse(cachedPoem);
                    setPoemState(prev => ({...prev, ...poemData, isLoading: false}));
                    return;
                }

                // remove cache if expired
                if (cachedPoem && cachedTime && (now - parseInt(cachedTime, 10)) >= expirationTime) {
                    localStorage.removeItem(cacheKey);
                    localStorage.removeItem(cacheTimeKey);
                }

                const response = await fetch(`/api/poems?chapter=${chapter}&&number=${numStr}`);
                if (response.status !== 200) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }
                
                const responseData = await response.json();
                const exchange = responseData[0];
                const transTemp = responseData[1];
                const sources = responseData[2];
                const relatedWithEvidence = responseData[3];
                const tags = responseData[4];
                const pls = responseData[6];
                const otherRecipients = responseData[35] || [];
                const otherRecipientNames = [
                    otherRecipients[0] || "",
                    otherRecipients[1] || "",
                    otherRecipients[2] || ""
                ];
                const otherRecipientData = dataBySlot(otherRecipientNames, responseData[38] || "");

                const unintendedRecipients = responseData[36] || [];
                const unintendedRecipientNames = [
                    unintendedRecipients[0] || "",
                    unintendedRecipients[1] || "",
                    unintendedRecipients[2] || ""
                ];
                const unintendedRecipientData = dataBySlot(unintendedRecipientNames, responseData[39] || "");

                const groupParticipants = responseData[37] || [];
                const groupParticipantNames = [
                    groupParticipants[0] || "",
                    groupParticipants[1] || "",
                    groupParticipants[2] || "",
                    groupParticipants[3] || "",
                    groupParticipants[4] || ""
                ];
                const groupParticipantData = dataBySlot(groupParticipantNames, responseData[40] || "")
                
                // form speaker set
                let speaker = [...new Set(exchange.map(e => e.start.properties.name))];

                // form addressee set
                let addressee = [...new Set(exchange.map(e => e.end.properties.name))];

                let translations = {};
                transTemp.forEach(e => {
                    translations[e[0]] = e[1];
                });

                // allusion data
                let src_obj = [];
                let index = 0;
                let entered_honka = [];

                sources.forEach(e => {
                const honkaKey = String(e[0] || '').replace(/\s+/g, ' ').trim();

                //source label
                const rawTitle = String(e[1] || '').trim();
                const rawOrder = String(e[4] || '').trim();

                // title and order
                const formattedSource = rawTitle + (rawOrder ? ` ${rawOrder}` : '');

                if (entered_honka.includes(honkaKey)) {
                    const i = src_obj.findIndex(el => el.honka === honkaKey);

                    // add sources
                    if (!src_obj[i].sourceList) {
                    src_obj[i].sourceList = [];
                    }
                    if (!src_obj[i].entries) src_obj[i].entries = [];
                    if (rawTitle && !src_obj[i].entries.some(x => x.title === rawTitle && x.order === rawOrder)) {
                        src_obj[i].entries.push({ title: rawTitle, order: rawOrder });
                    }

                    // title-only, skip blanks/NAs
                    if (formattedSource && !src_obj[i].sourceList.includes(formattedSource)) {
                    src_obj[i].sourceList.push(formattedSource);
                    src_obj[i].source = src_obj[i].sourceList.join(' / ');
                    src_obj[i].order = '';
                    }

                    // merge translations without duplicates
                    const trExists = src_obj[i].translation.some(([who, txt]) => who === e[5] && txt === e[6]);
                    if (!trExists) {
                    src_obj[i].translation.push([e[5], e[6]]);
                    }

                    return; // avoid creating another duplicate
                } else {
                    const obj = {
                        id: index,
                        honka: honkaKey,
                        source: formattedSource,
                        romaji: e[2],
                        poet: e[3],
                        order: '',
                        translation: [[e[5], e[6]]],
                        notes: e[7],
                        sourceList: [],
                        entries: rawTitle ? [{ title: rawTitle, order: rawOrder }] : [],
                    };
                    if (formattedSource) obj.sourceList.push(formattedSource);
                    src_obj.push(obj);
                    entered_honka.push(honkaKey);
                    index++;
                }
            });

                // set peom id
                let poemId = null;
                if (pls && pls[0]) {
                    poemId = Object.values(pls[0])[0] || null;
                }

                const newPoemState = {
                    speaker: speaker,
                    addressee: addressee,
                    JPRM: [
                        exchange[0]?.segments[0]?.end?.properties?.Japanese,
                        exchange[0]?.segments[0]?.end?.properties?.Romaji
                    ],
                    trans: translations,
                    source: src_obj,
                    relWithEvidence: relatedWithEvidence,
                    tag: tags,
                    notes: exchange[0]?.segments[0]?.end?.properties?.notes,
                    isLoading: false,
                    poemId: poemId,
                    narrativeContext: responseData[7],
                    paraphrase: responseData[8],
                    handwritingDescription: responseData[9],
                    paperMediumType: responseData[10],
                    deliveryStyle: responseData[11],
                    season: responseData[12],
                    kigo: responseData[13],
                    pt: Array.isArray(responseData[14]) ? responseData[14] : [],
                    pw: responseData[15],
                    proxy: responseData[16],
                    // unused messenger
                    messenger: responseData[17],
                    age: responseData[18],
                    repCharacter: responseData[19],
                    placeOfComp: responseData[20],
                    placeOfReceipt: responseData[21],
                    spoken: responseData[22],
                    written: responseData[23],
                    season_evidence: responseData[24],
                    placeOfComp_evidence: responseData[25],
                    placeOfReceipt_evidence: responseData[26],
                    groupPoems: responseData[27],
                    replyPoems: responseData[28],
                    furtherReadings: responseData[29],
                    spoken_or_written_evidence: responseData[30],
                    repliesToThis: responseData[31],
                    complete: responseData[32],
                    last_updated: responseData[33],
                    otherTranslations: responseData[34] || [],
                    otherRecipients: [...otherRecipients],
                    unintendedRecipients: [...unintendedRecipients],
                    groupParticipants: [...groupParticipants],

                    otherRecipientData: otherRecipientData,
                    unintendedRecipientData: unintendedRecipientData,
                    groupParticipantData: groupParticipantData,
                    
                    userNotes: exchange[0]?.segments[0]?.end?.properties?.userNotes
                };
                
                setPoemState(prev => ({...prev, ...newPoemState}));
                
                try {
                    const now = Date.now();
                    localStorage.setItem(cacheKey, JSON.stringify(newPoemState));
                    localStorage.setItem(cacheTimeKey, now.toString());
                } catch (storageError) {
                    console.error('Cache storage failed:', storageError);
                }
                
            } catch (error) {
                console.error('Error fetching poem data:', error);
                setPoemState(prev => ({...prev, isLoading: false}));
            }
        };
        
        fetchPoemData();
    }, [chapter, number, numStr, refreshTrigger]);

    // listen to the updatePoemData event and trigger a refresh of the poem data
    useEffect(() => {
        const handleUpdatePoemData = (event) => {
            const { chapter: updatedChapter, number: updatedNumber } = event.detail;
            // only refresh if the updated poem matches the currently displayed poem
            if (updatedChapter === chapter && updatedNumber === number) {
                setRefreshTrigger(prev => prev + 1);
            }
        };
        
        window.addEventListener('updatePoemData', handleUpdatePoemData);
        
        return () => {
            window.removeEventListener('updatePoemData', handleUpdatePoemData);
        };
    }, [chapter, number]);

    useEffect(() => {
        setRefreshTrigger(0);
    }, [chapter, number]);

    const clearPoemCache = () => {
        localStorage.removeItem(`poem_${chapter}_${number}`);
        localStorage.removeItem(`poem_${chapter}_${number}_time`);
    };

    const [translators, setTranslators] = useState([]);
    const [userTranslationRefresh, setUserTranslationRefresh] = useState(0);

    const loadTranslators = () =>
        fetch('/api/poems/edit_poem/edit_translators')
            .then(res => res.json())
            .then(setTranslators)
            .catch(err => {
                console.error('Error loading translators:', err);
                setTranslators([]);
            });

    useEffect(() => { loadTranslators(); }, []);

    // tolerant of stale cached shapes ('N/A' strings, Waley's [text, page] array)
    const getTransText = (name) => {
        const v = poemState.trans?.[name];
        const s = Array.isArray(v) ? v[0] : v;
        return typeof s === 'string' && s !== 'N/A' ? s : '';
    };

    const saveTranslation = (name, newValue) => {
        const clean = stripP(newValue) ? newValue : '';
        setPoemState(prev => ({ ...prev, trans: { ...prev.trans, [name]: clean } }));
        clearPoemCache();
    };

    // EditableField's onSaved receives Tiptap HTML; plain fields should be stored in state as text
    const stripP = (h) => String(h ?? '').replace(/<\/p>\s*<p>/g, '\n').replace(/<[^>]+>/g, '').trim();

    const updateAllusion = (idx, patch) => {
        setPoemState(prev => ({
            ...prev,
            source: prev.source.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
        }));
    };

    const renderAllusionField = ({ source, idx, field, label, stateKey, datalistOptions, keepHtml = false }) => {
        const raw = source[stateKey];
        if (!isAdmin) return raw ? <FormatContent content={raw} /> : null;

        return (
            <EditableField
                pnum={poemState.poemId}
                extraPayload={{ honka: source.honka }}
                field={field}
                value={datalistOptions ? (raw ?? '') : toEditorHtml(raw)}
                label={label}
                datalistOptions={datalistOptions}
                onSaved={(f, newValue) => {
                    const plain = stripP(newValue);
                    const stored = keepHtml ? (plain ? newValue : '') : plain;
                    updateAllusion(idx, {
                        [stateKey]: stateKey === 'honka' ? stored.replace(/\s+/g, ' ') : stored,
                    });
                    clearPoemCache();
                }}
            >
                {stripP(raw)
                    ? <FormatContent content={raw} />
                    : <em className={styles.addPrompt} style={{ opacity: 0.6 }}>+ add {label.toLowerCase()}</em>}
            </EditableField>
        );
    };

    // Editable (admin) or read-only (everyone else) view of a plain scalar field
    // stored directly on poemState[stateKey]. For admins, an empty value shows a
    // "+ Add ..." prompt so the field can be filled in. Non-admins get nothing
    // when the field is empty.
    const renderScalarField = ({ field, label, stateKey }) => {
        const raw = poemState[stateKey];
        if (!isAdmin) return raw ? <FormatContent content={raw} /> : null;

        return (
            <EditableField
                pnum={poemState.poemId}
                field={field}
                value={toEditorHtml(raw)}
                label={label}
                onSaved={(f, newValue) => {
                    // Tiptap returns "<p></p>" when cleared; store '' so the add prompt returns
                    setPoemState(prev => ({ ...prev, [stateKey]: stripP(newValue) ? newValue : '' }));
                    clearPoemCache();
                }}
            >
                {Boolean(stripP(raw))
                    ? <FormatContent content={raw} />
                    : <em className={styles.addPrompt} style={{ opacity: 0.6 }}>+ Add {label.toLowerCase()}</em>}
            </EditableField>
        );
    };

    // Same as renderScalarField, wrapped in a titled "detailItem" block for the
    // More Details panel. Hidden entirely for non-admins when there's no data.
    const renderScalarDetail = ({ title, ...fieldProps }) => {
        if (!poemState[fieldProps.stateKey] && !isAdmin) return null;

        return (
            <div className={styles.detailItem}>
                <h3>{title}</h3>
                {renderScalarField(fieldProps)}
            </div>
        );
    };

    const SpeakerAddresseeInfo = ({ speaker, addressee, poemId }) => {

        const chapterName = chapterNames[chapter];
        
        return (
            <div className={styles.translatorInfo}>
                <div className={styles.speakerAddresseeContainer}>
                    <div className={styles.speakerLine}>
                        {Array.isArray(speaker) ? (
                            speaker.map((spk, index) => (
                                <a key={index} href={`/characters/${encodeURIComponent(spk)}`} className={styles.characterLink}>
                                    {spk || "N/A"}{index === 0 ? ">>" : ""}
                                </a>
                            ))
                        ) : (
                            <a href={`/characters/${encodeURIComponent(speaker)}`} className={styles.characterLink}>
                                {(speaker || "N/A")}{">>"}
                            </a>
                        )}
                    </div>
                    <div className={styles.addresseeLine}>
                        {Array.isArray(addressee) ? (
                            addressee.map((addr, index) => (
                                <a key={index} href={`/characters/${encodeURIComponent(addr)}`} className={styles.characterLink}>
                                    {index === 0 ? ">>" : ""}{addr || "N/A"}
                                </a>
                            ))
                        ) : (
                            <a href={`/characters/${encodeURIComponent(addressee)}`} className={styles.characterLink}>
                                {">>"}{(addressee || "N/A")}
                            </a>
                        )}
                    </div>
                </div>
                <div className={styles.poemCodeContainer}>
                    <div className={styles.poemCodeMain}>
                        {poemId?.substring(0, 4)}<br/>{poemId?.substring(4)}
                    </div>
                    <div className={styles.chapterName}>
                        {chapterName?.split(' ').slice(-1)[0] || ''}
                    </div>
                </div>
            </div>
        );
    };

    const [allPoems, setAllPoems] = useState([]);

    useEffect(() => {
        if (!isAdmin) return;
        fetch('/api/poems/edit_poem/edit_poems')
            .then(res => res.json())
            .then(list => setAllPoems(Array.isArray(list) ? list : []))
            .catch(err => {
                console.error('Error loading poems:', err);
                setAllPoems([]);
            });
    }, [isAdmin]);

    if (poemState.isLoading) {
        return <div className={styles.loadingContainer}>Loading poem...</div>;
    }
    //section has-content flags
    const hasContext = !!poemState.narrativeContext;
    const hasSummary = !!poemState.paraphrase;
    const hasCommentary = !!poemState.notes;
    const isTrue = (v) => v === true || v === 'true';

    const spokenwritten = [
    ['Spoken', isTrue(poemState.spoken)],
    ['Written', isTrue(poemState.written)],
    ];
    const hasDetails = Boolean(
    poemState.paperMediumType ||
    poemState.deliveryStyle ||
    poemState.season ||
    (poemState.kigo && (poemState.kigo.jp || poemState.kigo.en)) ||
    (Array.isArray(poemState.pt) && poemState.pt.length > 0) ||
    (Array.isArray(poemState.pw) && poemState.pw.length > 0) ||
    poemState.placeOfComp ||
    poemState.placeOfReceipt ||
    poemState.spoken === 'true' ||
    poemState.written === 'true' ||
    (Array.isArray(poemState.tag) && poemState.tag.length > 0) || //display all tags under more details
    (Array.isArray(poemState.repliesToThis) && poemState.repliesToThis.length > 0) ||
    (Array.isArray(poemState.replyPoems) && poemState.replyPoems.length > 0) ||
    (Array.isArray(poemState.relWithEvidence) && poemState.relWithEvidence.length > 0) ||
    (Array.isArray(poemState.groupPoems) && poemState.groupPoems.length > 0) ||
    (Array.isArray(poemState.source) && poemState.source.length > 0) ||
    (Array.isArray(poemState.furtherReadings) && poemState.furtherReadings.length > 0) ||
    poemState.handwritingDescription
    );

    // For admins, every panel contains editable add-prompts, so none should look "empty"
    const showEmptyContext = !hasContext && !isAdmin;
    const showEmptySummary = !hasSummary && !isAdmin;
    const showEmptyCommentary = !hasCommentary && !isAdmin;
    const showEmptyDetails = !hasDetails && !isAdmin;

    return (
        <div className={styles.poemPageContainer}>
            <section className={styles.imageSection}>
                <img 
                    className={styles.fullBackgroundImage} 
                    src="/images/poem_background.jpg" 
                    alt="Poem background" 
                />

                {/* left part: poem itself */}
                <div className={styles.poemOriginalSection}>
                    <div className={styles.japaneseText}>
                        {poemState.JPRM[0]?.split('\n').map((line, index) => (
                            <div key={`jp-${index}`} className={styles.japaneseTextLine}>
                                {line.split('').map((char, cIndex) => (
                                    <span key={`char-${cIndex}`} className={styles.japaneseChar}>
                                        {char}
                                    </span>
                                ))}
                            </div>
                        ))}
                    </div>
                    
                    <div className={styles.favButtonContainer}>
                        <FavButton poemId={poemState.poemId} JPRM={poemState.JPRM[0]} />
                    </div>
                </div>

                <div className={styles.romajiText}>
                    {poemState.JPRM[1]?.split('\n').map((line, index) => (
                        <p key={`rm-${index}`} className={styles.romajiLine}>{line}</p>
                    ))}
                </div>

                {/* right part: info grid */}
                <div className={styles.poemInfoGrid}>
                    <div className={`${styles.gridBox} ${styles.speakerBox}`}>
                        <span className={styles.label}>
                            {Array.isArray(poemState.speaker) ? (
                                <>
                                    {poemState.speaker.map((speaker, index) => (
                                        <a key={index} href={`/characters/${encodeURIComponent(speaker)}`} className={styles.characterLink}>
                                            {speaker || "N/A"}
                                        </a>
                                    ))}
                                    <span className={styles.poemFromText}>
                                        POEM FROM
                                        <span className={styles.arrowFrom}>{">>"}</span>
                                    </span>
                                </>
                            ) : (
                                <>
                                    <a href={`/characters/${encodeURIComponent(poemState.speaker)}`} className={styles.characterLink}>
                                        {poemState.speaker || "N/A"}
                                    </a>
                                    <span className={styles.poemFromText}>
                                        POEM FROM
                                        <span className={styles.arrowFrom}>{">>"}</span>
                                    </span>
                                </>
                            )}
                        </span>
                    </div>
                    
                    <div className={`${styles.gridBox} ${styles.addresseeBox}`}>
                        <span className={styles.label}>
                            {Array.isArray(poemState.addressee) ? (
                                <>
                                    {poemState.addressee.map((addr, index) => (
                                        <a key={index} href={`/characters/${encodeURIComponent(addr)}`} className={styles.characterLink}>
                                            {addr || "N/A"}
                                        </a>
                                    ))}
                                    <span className={styles.poemToText}>
                                        POEM TO
                                        <span className={styles.arrowTo}>{">>"}</span>
                                    </span>
                                </>
                            ) : (
                                <>
                                    <a href={`/characters/${encodeURIComponent(poemState.addressee)}`} className={styles.characterLink}>
                                        {(poemState.addressee || "N/A")}
                                    </a>
                                    <span className={styles.poemToText}>
                                        POEM TO
                                        <span className={styles.arrowTo}>{">>"}</span>
                                    </span>
                                </>
                            )}
                        </span>
                    </div>
                    
                    <div className={`${styles.gridBox} ${styles.ageBox}`}>
                        {isAdmin ? (
                            <EditableField
                                pnum={poemState.poemId}
                                field="age"
                                value={poemState.age}
                                label="Genji's Age"
                                inputType="number"
                                onSaved={(field, newValue) => {
                                    setPoemState(prev => ({ ...prev, [field]: newValue }));
                                    localStorage.removeItem(`poem_${chapter}_${number}`);
                                    localStorage.removeItem(`poem_${chapter}_${number}_time`);
                                }}
                            >
                                <span className={styles.ageVal}>{(poemState.age < 10 ? `0${poemState.age}` : poemState.age) || '00'}</span>
                            </EditableField>
                        ) : (
                            <span className={styles.ageVal}>{(poemState.age < 10 ? `0${poemState.age}` : poemState.age) || '00'}</span>
                        )}
                        <span className={styles.ageLabel}>GENJI&apos;S AGE</span>
                    </div>
                    
                    <div className={`${styles.gridBox} ${styles.messengerBox}`}>
                        <span className={styles.messengerValue}>
                            {poemState.messenger ? (
                                <a href={`/characters/${encodeURIComponent(poemState.messenger)}`} className={styles.characterLink}>
                                    {poemState.messenger}
                                </a>
                            ) : (
                                'NONE'
                                
                            )}
                            { isAdmin ? (
                                <EditableField
                                    pnum={poemState.poemId}
                                    field="messenger"
                                    value={poemState.messenger}
                                    label="Messenger"
                                    datalistOptions={availableCharacters} // fetch from /api/poems/edit_characters, same as before
                                    onSaved={(field, newValue) => {
                                        setPoemState(prev => ({ ...prev, [field]: newValue }));
                                        localStorage.removeItem(`poem_${chapter}_${number}`);
                                        localStorage.removeItem(`poem_${chapter}_${number}_time`);
                                    }}
                                >
                                    <span className={styles.messengerLabel}>EDIT MESSENGER</span>

                                </EditableField>
                            ) : (
                                <>
                                {poemState.messenger
                                    ? <span className={styles.messengerLabel}>MESSENGER</span>
                                    : 'NO MESSENGER'}
                                </>
                            )}
                        </span>
                    </div>
                    
                    <div className={`${styles.gridBox} ${styles.proxyBox}`}>
                        <span className={styles.messengerValue}>
                            {/* show nothing when no data is available */}
                            {poemState.proxy ? ( 
                                <>
                                    <a href={`/characters/${encodeURIComponent(poemState.proxy)}`} className={styles.proxyValue}>
                                        {poemState.proxy}
                                    </a>
                                </>
                            ) : (
                                <span className={styles.proxyValue}>NONE</span>
                            )}
                            {isAdmin ? (
                                <EditableField
                                    pnum={poemState.poemId}
                                    field="proxy"
                                    value={poemState.proxy}
                                    label="Proxy Poet"
                                    datalistOptions={availableCharacters} // fetch from /api/poems/edit_characters, same as before
                                    onSaved={(field, newValue) => {
                                        setPoemState(prev => ({ ...prev, [field]: newValue }));
                                        localStorage.removeItem(`poem_${chapter}_${number}`);
                                        localStorage.removeItem(`poem_${chapter}_${number}_time`);
                                    }}
                                >
                                    <span className={styles.proxyLabel}>EDIT PROXY POET</span>
                                </EditableField>
                            ) : (
                                <>
                                {poemState.messenger
                                    ? <span className={styles.proxyLabel}>PROXY POET</span>
                                    : 'NO PROXY'}
                                </>
                            )}
                        </span>
                    </div>
                    
                    <div className={`${styles.gridBox} ${styles.poemlastupdatedBox}`}>
                        {poemState.last_updated && (
                            <>
                                <span className={styles.poemlastupdatedLabel}>UPDATED ON</span>
                                <span className={styles.poemlastupdatedValue}>{FormatTime(poemState.last_updated)['year']}.</span>
                                <span className={styles.poemlastupdatedValue}>{FormatTime(poemState.last_updated)['monthdate']}</span>
                            </>
                        )}
                    </div>

                    <div className={`${styles.gridBox} ${styles.spokenBox}`}>
                        <div className={styles.spokenContainer}>
                            { isAdmin ? (
                                
                                <EditableField
                                    pnum={poemState.poemId}
                                    field='spokenwritten'
                                    value={spokenwritten}
                                    label="Spoken Written"
                                    multisel={true}
                                    multiselOptions={[
                                        'Spoken',
                                        'Written'
                                    ]}
                                    onSaved={(field, newValue) => {
                                    setPoemState(prev => ({
                                        ...prev,
                                        spoken: String(newValue.includes('Spoken')),
                                        written: String(newValue.includes('Written')),
                                    }));
                                    localStorage.removeItem(`poem_${chapter}_${number}`);
                                    localStorage.removeItem(`poem_${chapter}_${number}_time`);
                                    }}
                                >
                                <>
                                    {/* no data shown if no data is available */}
                                    {poemState.spoken && (
                                        <>
                                            {poemState.spoken === 'false' ? (
                                                <span className={styles.crossedOut}>spoken</span> 
                                            ) : (
                                                <span>spoken</span>
                                            )}
                                        </>
                                    )}

                                    {(poemState.spoken || poemState.written) && <br/>}

                                    {poemState.written && (
                                        <>
                                            {poemState.written === 'false' ? (
                                                <span className={styles.crossedOut}>written</span> 
                                            ) : (
                                                <span>written</span>
                                            )}
                                        </>
                                    )}
                                </>
                                </EditableField>
                            ) : (
                                <>
                                    {/* no data shown if no data is available */}
                                    {poemState.spoken && (
                                        <>
                                            {poemState.spoken === 'false' ? (
                                                <span className={styles.crossedOut}>spoken</span> 
                                            ) : (
                                                <span>spoken</span>
                                            )}
                                        </>
                                    )}

                                    {(poemState.spoken || poemState.written) && <br/>}

                                    {poemState.written && (
                                        <>
                                            {poemState.written === 'false' ? (
                                                <span className={styles.crossedOut}>written</span> 
                                            ) : (
                                                <span>written</span>
                                            )}
                                        </>
                                    )}
                                </>
                            )}
                        </div>
                    </div>

                    <div className={`${styles.gridBox} ${styles.poemTypeBox}`}>
                        <div className={styles.poemTypeContainer}>
                            <span className={styles.poemTypeLabel}>
                                <span>POEM TYPE</span>
                            </span>
                            {isAdmin ? (
                                <EditableField
                                    pnum={poemState.poemId}
                                    field="poemType"
                                    value={poemState.tag}
                                    label="Poem Type"
                                    multisel={true}
                                    multiselOptions={[
                                        'Proffered Poem',
                                        'Reply Poem',
                                        'Soliloquy',
                                        'Group Poem'
                                    ]}
                                    onSaved={(field, newValue) => {
                                        const updatedTechniques = [
                                            ['Proffered Poem', newValue.includes('Proffered Poem')],
                                            ['Reply Poem', newValue.includes('Reply Poem')],
                                            ['Soliloquy', newValue.includes('Soliloquy')],
                                            ['Group Poem', newValue.includes('Group Poem')],
                                        ];
                                        setPoemState(prev => ({
                                            ...prev,
                                            tag: updatedTechniques
                                        }));

                                        localStorage.removeItem(`poem_${chapter}_${number}`);
                                        localStorage.removeItem(`poem_${chapter}_${number}_time`);
                                    }}
                                >
                                <div className={styles.checkboxGroup}>
                                    <span>PROFFERED {poemState.tag?.some(item => item[0] === 'Proffered Poem' && item[1]) ? '☑' : '☐'}</span>
                                    <span>REPLY {poemState.tag?.some(item => item[0]?.includes('Reply Poem') && item[1]) ? '☑' : '☐'}</span>
                                    <span>SOLILOQUY {poemState.tag?.some(item => item[0]?.includes('Soliloquy') && item[1]) ? '☑' : '☐'}</span>
                                    <span>GROUP {poemState.tag?.some(item => item[0]?.includes('Group Poem') && item[1]) ? '☑' : '☐'}</span>
                                </div>

                                </EditableField>
                            ) : (
                                <div className={styles.checkboxGroup}>
                                    <span>PROFFERED {poemState.tag?.some(item => item[0] === 'Proffered Poem' && item[1]) ? '☑' : '☐'}</span>
                                    <span>REPLY {poemState.tag?.some(item => item[0]?.includes('Reply Poem') && item[1]) ? '☑' : '☐'}</span>
                                    <span>SOLILOQUY {poemState.tag?.some(item => item[0]?.includes('Soliloquy') && item[1]) ? '☑' : '☐'}</span>
                                    <span>GROUP {poemState.tag?.some(item => item[0]?.includes('Group Poem') && item[1]) ? '☑' : '☐'}</span>
                                </div>
                            )}
                        </div>
                    </div>
                    
                    <div className={`${styles.gridBox} ${styles.poemTechBox}`}>
                        <span className={styles.poemTechLabel}>
                            <span>POETIC TECHNIQUE</span>
                        </span>
                        {isAdmin ? (
                            <EditableField
                                pnum={poemState.poemId}
                                field="poeticTechnique"
                                value={poemState.pt}
                                label="Poetic Technique"
                                multisel={true}
                                multiselOptions={[
                                    'kakekotoba',
                                    'engo',
                                    'utamakura',
                                    'makurakotoba'
                                ]}
                                onSaved={(field, newValue) => {
                                    const updatedTechniques = [
                                        ['kakekotoba', newValue.includes('kakekotoba')],
                                        ['engo', newValue.includes('engo')],
                                        ['utamakura', newValue.includes('utamakura')],
                                        ['makurakotoba', newValue.includes('makurakotoba')],
                                    ];

                                    setPoemState(prev => ({
                                        ...prev,
                                        pt: updatedTechniques
                                    }));

                                    localStorage.removeItem(`poem_${chapter}_${number}`);
                                    localStorage.removeItem(`poem_${chapter}_${number}_time`);
                                }}
                            >
                        <div className={styles.techList}>
                            <span>{poemState.pt?.some(item => item[0] === 'kakekotoba' && item[1]) ? <FontAwesomeIcon icon={faCheckCircle} /> : <FontAwesomeIcon icon={faCircle} />} KAKEKOTOBA</span>
                            <span>{poemState.pt?.some(item => item[0] === 'engo' && item[1]) ? <FontAwesomeIcon icon={faCheckCircle} /> : <FontAwesomeIcon icon={faCircle} />} ENGO</span>
                            <span>{poemState.pt?.some(item => item[0] === 'utamakura' && item[1]) ? <FontAwesomeIcon icon={faCheckCircle} /> : <FontAwesomeIcon icon={faCircle} />} UTAMAKURA</span>
                            <span>{poemState.pt?.some(item => item[0] === 'makurakotoba' && item[1]) ? <FontAwesomeIcon icon={faCheckCircle} /> : <FontAwesomeIcon icon={faCircle} />} MAKURAKOTOBA</span>
                        </div>
                            </EditableField>
                        ) : (
                        <div className={styles.techList}>
                            <span>{poemState.pt?.some(item => item[0] === 'kakekotoba' && item[1]) ? <FontAwesomeIcon icon={faCheckCircle} /> : <FontAwesomeIcon icon={faCircle} />} KAKEKOTOBA</span>
                            <span>{poemState.pt?.some(item => item[0] === 'engo' && item[1]) ? <FontAwesomeIcon icon={faCheckCircle} /> : <FontAwesomeIcon icon={faCircle} />} ENGO</span>
                            <span>{poemState.pt?.some(item => item[0] === 'utamakura' && item[1]) ? <FontAwesomeIcon icon={faCheckCircle} /> : <FontAwesomeIcon icon={faCircle} />} UTAMAKURA</span>
                            <span>{poemState.pt?.some(item => item[0] === 'makurakotoba' && item[1]) ? <FontAwesomeIcon icon={faCheckCircle} /> : <FontAwesomeIcon icon={faCircle} />} MAKURAKOTOBA</span>
                        </div>
                        )}
                    </div>
                    
                    <div className={`${styles.gridBox} ${styles.chapterBox}`}>
                        <div className={styles.chapterPoemLabel}>
                            <span>CHAPTER</span>
                            <span>POEM</span>
                        </div>
                        <div className={styles.mainContent}>
                            <div className={styles.chapterKanjiContainer}>
                                <div className={styles.numberContainer}>
                                    <span>{(chapter < 10 ? `0${chapter}` : chapter)}</span>
                                    <span>{(number < 10 ? `0${number}` : number)}</span>
                                </div>

                                <div className={styles.chapterEnglish}>
                                    {chapter_name?.split(' ').slice(0, -1).join(' ')}
                                </div>
                            </div>
                            <div className={styles.chapterKanjiContainer}>
                                <span className={styles.chapterKanji}>
                                    {chapter_name?.split(' ').slice(-1)[0]}
                                </span>
                            </div>
                        </div>
                        
                    </div>
                    
                    <div className={`${styles.gridBox} ${styles.seasonBox}`}>
                        {isAdmin ? (
                            <EditableField
                                pnum={poemState.poemId}
                                field="season"
                                value={poemState.season}
                                label="Season"
                                options={['Spring', 'Summer', 'Autumn', 'Winter']}
                                onSaved={(field, newValue) => {
                                    setPoemState(prev => ({ ...prev, [field]: newValue }));
                                    localStorage.removeItem(`poem_${chapter}_${number}`);
                                    localStorage.removeItem(`poem_${chapter}_${number}_time`);
                                }}
                            >
                        <>
                            <span className={styles.seasonLabel}>{poemState.season ? poemState.season : 'SEASON'}</span>
                            <span className={styles.seasonIcon}>
                                {poemState.season?.toLowerCase() === ('spring') && '❀'}
                                {poemState.season?.toLowerCase() === ('summer') && '☼'}
                                {poemState.season?.toLowerCase() === ('autumn') && '✾'}
                                {poemState.season?.toLowerCase() === ('winter') && '❋'}
                                {!poemState.season && '-'}
                            </span>
                        </>
                            </EditableField>
                        ) : (
                        <>
                            <FormatContent className={styles.seasonLabel}>{poemState.season ? poemState.season : 'SEASON'}</FormatContent>
                            <span className={styles.seasonIcon}>
                                {poemState.season?.toLowerCase() === ('spring') && '❀'}
                                {poemState.season?.toLowerCase() === ('summer') && '☼'}
                                {poemState.season?.toLowerCase() === ('autumn') && '✾'}
                                {poemState.season?.toLowerCase() === ('winter') && '❋'}
                                {!poemState.season && '-'}
                            </span>
                        </>
                        )}
                    </div>
                </div>

                <PoemNavigation />
            </section>

            <section className={styles.analysisSection}>
                <div className={styles.analysisContainer}>
                    {/* Left Side - Analysis Panels with Toggles */}
                    <div className={styles.analysisLeft}>
                        <h2 className={styles.translationsHeader}>ANALYSIS</h2>
                            
                            {/* Narrative Context Panel */}
                            <div className={styles.analysisPanel}>
                                <div className={`${styles.panelHeader} ${showEmptyContext ? styles.panelHeaderEmpty : ''}`} onClick={() => togglePanel('context')}>
                                    <h2>WHERE WE ARE IN THE TALE</h2>
                                    <div className={`${styles.toggleArrow} ${expandedPanels.context ? styles.arrowExpanded : styles.arrowCollapsed}`}>
                                        ▼
                                    </div>
                                </div>
                                <div className={`${styles.panelContent} ${expandedPanels.context ? styles.expanded : styles.collapsed}`}>
                                    {renderScalarField({ field: 'narrativeContext', label: 'Narrative Context', stateKey: 'narrativeContext' })}
                                </div>
                            </div>

                            {/* Poem Summary Panel */}
                            <div className={styles.analysisPanel}>
                                <div className={`${styles.panelHeader} ${showEmptySummary ? styles.panelHeaderEmpty : ''}`} onClick={() => togglePanel('summary')}>
                                    <h2>WHAT THE POEM IS SAYING</h2>
                                    <div className={`${styles.toggleArrow} ${expandedPanels.summary ? styles.arrowExpanded : styles.arrowCollapsed}`}>
                                        ▼
                                    </div>
                                </div>
                                <div className={`${styles.panelContent} ${expandedPanels.summary ? styles.expanded : styles.collapsed}`}>
                                    {renderScalarField({ field: 'paraphrase', label: 'Paraphrase', stateKey: 'paraphrase' })}
                                </div>
                            </div>

                            {/* Commentary Panel */}
                            <div className={styles.analysisPanel}>
                                <div className={`${styles.panelHeader} ${showEmptyCommentary ? styles.panelHeaderEmpty : ''}`} onClick={() => togglePanel('commentary')}>
                                    <h2>COMMENTARY</h2>
                                    <div className={`${styles.toggleArrow} ${expandedPanels.commentary ? styles.arrowExpanded : styles.arrowCollapsed}`}>
                                        ▼
                                    </div>
                                </div>
                                <div className={`${styles.panelContent} ${expandedPanels.commentary ? styles.expanded : styles.collapsed}`}>
                                    {renderScalarField({ field: 'notes', label: 'Notes', stateKey: 'notes' })}
                                </div>
                            </div> 

                            {/* More Details Panel */}
                            <div className={styles.analysisPanel}>
                                <div className={`${styles.panelHeader} ${showEmptyDetails ? styles.panelHeaderEmpty : ''}`} onClick={() => togglePanel('details')}>
                                    <h2>MORE DETAILS</h2>
                                    <div className={`${styles.toggleArrow} ${expandedPanels.details ? styles.arrowExpanded : styles.arrowCollapsed}`}>
                                        ▼
                                    </div>
                                </div>
                                <div className={`${styles.panelContent} ${expandedPanels.details ? styles.expanded : styles.collapsed}`}>

                                {/* Other Recipients */}
                                <RecipientSlots
                                    title="OTHER RECIPIENTS"
                                    slotLabelBase="OTHER RECIPIENT"
                                    names={poemState.otherRecipients}
                                    data={poemState.otherRecipientData}
                                />

                                {/* Unintended Recipients */}
                                <RecipientSlots
                                    title="UNINTENDED RECIPIENTS"
                                    slotLabelBase="UNINTENDED RECIPIENT"
                                    names={poemState.unintendedRecipients}
                                    data={poemState.unintendedRecipientData}
                                />

                                {/* Group Participants */}
                                <RecipientSlots
                                    title="GROUP PARTICIPANTS"
                                    slotLabelBase="GROUP PARTICIPANT"
                                    names={poemState.groupParticipants}
                                    data={poemState.groupParticipantData}
                                    />
                                    
                                {renderScalarDetail({ title: 'PAPER/MEDIUM', field: 'paperMediumType', label: 'Paper/Medium', stateKey: 'paperMediumType' })}

                                {renderScalarDetail({ title: 'HANDWRITING DESCRIPTION', field: 'handwritingDescription', label: 'Handwriting Description', stateKey: 'handwritingDescription' })}

                                {renderScalarDetail({ title: 'DELIVERY STYLE', field: 'deliveryStyle', label: 'Delivery Style', stateKey: 'deliveryStyle' })}
                                
                                {poemState.season && (
                                    <div className={styles.detailItem}>
                                        <h3>SEASON IN NARRATIVE</h3>
                                        {isAdmin ? (
                                            <EditableField
                                                pnum={poemState.poemId}
                                                field="season"
                                                value={poemState.season}
                                                label="Season"
                                                options={['Spring', 'Summer', 'Autumn', 'Winter']}
                                                onSaved={(field, newValue) => {
                                                    setPoemState(prev => ({ ...prev, [field]: newValue }));
                                                    localStorage.removeItem(`poem_${chapter}_${number}`);
                                                    localStorage.removeItem(`poem_${chapter}_${number}_time`);
                                                }}
                                            >
                                                <div className={styles.withEvidence}>
                                                    <EvidenceDropdown
                                                        content={poemState.season}
                                                        evidence={poemState.season_evidence}
                                                    />
                                                </div>
                                            </EditableField>
                                        ) : (
                                            <div className={styles.withEvidence}>
                                                <EvidenceDropdown
                                                    content={poemState.season}
                                                    evidence={poemState.season_evidence}
                                                />
                                            </div>
                                        )}
                                    </div>
                                )}
                                
                                {poemState.kigo.length > 0 && (
                                    <div className={styles.detailItem}>
                                        <h3>SEASONAL WORDS</h3>
                                        {poemState.kigo.map((kigoItem, index) => {
                                            const label = kigoItem.japanese && kigoItem.english
                                                ? `${kigoItem.japanese} — ${kigoItem.english}`
                                                : (kigoItem.japanese || kigoItem.english || '');

                                            const wordLabel = isAdmin ? (
                                                <span>
                                                    <EditableField
                                                        pnum={poemState.poemId}
                                                        field="kigoJapanese"
                                                        extraPayload={{ english: kigoItem.english, japanese: kigoItem.japanese }}
                                                        value={toEditorHtml(kigoItem.japanese)}
                                                        label="Seasonal Word (Japanese)"
                                                        onSaved={(field, newValue) => {
                                                            const japanese = stripP(newValue);
                                                            setPoemState(prev => ({
                                                                ...prev,
                                                                kigo: prev.kigo.map((k, i) =>
                                                                    i === index ? { ...k, japanese: japanese || null } : k
                                                                ),
                                                            }));
                                                            clearPoemCache();
                                                        }}
                                                    >
                                                        {kigoItem.japanese || <em>(add Japanese)</em>}
                                                    </EditableField>
                                                    {' — '}
                                                    <EditableField
                                                        pnum={poemState.poemId}
                                                        field="kigoEnglish"
                                                        extraPayload={{ english: kigoItem.english, japanese: kigoItem.japanese }}
                                                        value={toEditorHtml(kigoItem.english)}
                                                        label="Seasonal Word (English)"
                                                        required
                                                        onSaved={(field, newValue) => {
                                                            const english = stripP(newValue);
                                                            setPoemState(prev => ({
                                                                ...prev,
                                                                kigo: prev.kigo.map((k, i) =>
                                                                    i === index ? { ...k, english } : k
                                                                ),
                                                            }));
                                                            clearPoemCache();
                                                        }}
                                                    >
                                                        {kigoItem.english || <em>(add English)</em>}
                                                    </EditableField>
                                                </span>
                                            ) : label;

                                            const evidenceNode = isAdmin ? (
                                                <EditableField
                                                    pnum={poemState.poemId}
                                                    field="kigoEvidence"
                                                    extraPayload={{ english: kigoItem.english, japanese: kigoItem.japanese }}
                                                    value={toEditorHtml(kigoItem.evidence)}
                                                    label="Seasonal Word Evidence"
                                                    onSaved={(f, newValue) => {
                                                        setPoemState(prev => ({
                                                            ...prev,
                                                            kigo: prev.kigo.map((k, i) =>
                                                                i === index ? { ...k, evidence: stripP(newValue) ? newValue : null } : k
                                                            ),
                                                        }));
                                                        clearPoemCache();
                                                    }}
                                                >
                                                    {kigoItem.evidence
                                                        ? <FormatContent content={kigoItem.evidence} />
                                                        : <em>(add evidence)</em>}
                                                </EditableField>
                                            ) : kigoItem.evidence;

                                            return (
                                                <div key={index} className={styles.seasonalWordItem}>
                                                    <div className={styles.withEvidence}>
                                                        <EvidenceDropdown content={wordLabel} evidence={evidenceNode} />
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                                
                                <div className={styles.detailItem}>
                                    <h3>POETIC TECHNIQUES EMPLOYED</h3>
                                    { isAdmin ? (
                                        <EditableField
                                            pnum={poemState.poemId}
                                            field="poeticTechnique"
                                            value={poemState.pt}
                                            label="Poetic Technique"
                                            multisel={true}
                                            multiselOptions={[
                                                'kakekotoba',
                                                'engo',
                                                'utamakura',
                                                'makurakotoba'
                                            ]}
                                            onSaved={(field, newValue) => {
                                                const updatedTechniques = [
                                                    ['kakekotoba', newValue.includes('kakekotoba')],
                                                    ['engo', newValue.includes('engo')],
                                                    ['utamakura', newValue.includes('utamakura')],
                                                    ['makurakotoba', newValue.includes('makurakotoba')],
                                                ];

                                                setPoemState(prev => ({
                                                    ...prev,
                                                    pt: updatedTechniques
                                                }));

                                                localStorage.removeItem(`poem_${chapter}_${number}`);
                                                localStorage.removeItem(`poem_${chapter}_${number}_time`);
                                            }}
                                        >
                                        {poemState.pt
                                            .filter(item => item[1])
                                            .map((item, idx) => (
                                                <FormatContent key={idx} content={item[0]} />
                                            ))}
                                        </EditableField>
                                    ) : (
                                        <>
                                        {poemState.pt 
                                            .filter(item =>item[1])
                                            .map((item, idx) => (
                                                <FormatContent key={idx} content={item[0]} />
                                            ))
                                        }
                                        </>
                                    )}

                                </div>{poemState.pw && poemState.pw.length > 0 && (
                                    <div className={styles.detailItem}>
                                        <h3>POETIC WORD</h3>
                                        {poemState.pw.map((word, index) => (
                                            <div key={index} className={styles.poeticWordItem}>
                                                {word.name !== undefined && (
                                                    isAdmin ? (
                                                        <EditableField
                                                            pnum={poemState.poemId}
                                                            extraPayload={{ pwId: word.name }}
                                                            field="name"
                                                            value={word.name}
                                                            label="name"
                                                            onSaved={(field, newValue) => {
                                                                setPoemState(prev => ({
                                                                    ...prev,
                                                                    pw: prev.pw.map((w, i) => i === index ? { ...w, name: newValue } : w)
                                                                }));
                                                                localStorage.removeItem(`poem_${chapter}_${number}`);
                                                                localStorage.removeItem(`poem_${chapter}_${number}_time`);
                                                            }}
                                                        >
                                                            <div className={styles.poeticWordDetails}>
                                                                <FormatContent content={word.name} />
                                                            </div>
                                                        </EditableField>
                                                    ) : (
                                                        <div className={styles.poeticWordDetails}>
                                                            <FormatContent content={word.name} />
                                                        </div>
                                                    )
                                                )}

                                                {word.english_equiv !== undefined && (
                                                    isAdmin ? (
                                                        <EditableField
                                                            pnum={poemState.poemId}
                                                            extraPayload={{ pwId: word.name }}
                                                            field="english_equiv"
                                                            value={word.english_equiv}
                                                            label="English Equivalent"
                                                            onSaved={(field, newValue) => {
                                                                setPoemState(prev => ({
                                                                    ...prev,
                                                                    pw: prev.pw.map((w, i) => i === index ? { ...w, english_equiv: newValue } : w)
                                                                }));
                                                                localStorage.removeItem(`poem_${chapter}_${number}`);
                                                                localStorage.removeItem(`poem_${chapter}_${number}_time`);
                                                            }}
                                                        >
                                                            <div className={styles.poeticWordDetails}>
                                                                <FormatContent content={word.english_equiv} />
                                                            </div>
                                                        </EditableField>
                                                    ) : (
                                                        <div className={styles.poeticWordDetails}>
                                                            <FormatContent content={word.english_equiv} />
                                                        </div>
                                                    )
                                                )}

                                                {word.kanji_hiragana !== undefined && (
                                                    isAdmin ? (
                                                        <EditableField
                                                            pnum={poemState.poemId}
                                                            extraPayload={{ pwId: word.name }}
                                                            field="kanji_hiragana"
                                                            value={word.kanji_hiragana}
                                                            label="kanji hiragana"
                                                            onSaved={(field, newValue) => {
                                                                setPoemState(prev => ({
                                                                    ...prev,
                                                                    pw: prev.pw.map((w, i) => i === index ? { ...w, kanji_hiragana: newValue } : w)
                                                                }));
                                                                localStorage.removeItem(`poem_${chapter}_${number}`);
                                                                localStorage.removeItem(`poem_${chapter}_${number}_time`);
                                                            }}
                                                        >
                                                            <div className={styles.poeticWordDetails}>
                                                                <FormatContent content={word.kanji_hiragana} />
                                                            </div>
                                                        </EditableField>
                                                    ) : (
                                                        <div className={styles.poeticWordDetails}>
                                                            <FormatContent content={word.kanji_hiragana} />
                                                        </div>
                                                    )
                                                )}

                                                {word.gloss !== undefined && (
                                                    isAdmin ? (
                                                        <EditableField
                                                            pnum={poemState.poemId}
                                                            extraPayload={{ pwId: word.name }}
                                                            field="gloss"
                                                            value={word.gloss}
                                                            label="Gloss"
                                                            onSaved={(field, newValue) => {
                                                                setPoemState(prev => ({
                                                                    ...prev,
                                                                    pw: prev.pw.map((w, i) => i === index ? { ...w, gloss: newValue } : w)
                                                                }));
                                                                localStorage.removeItem(`poem_${chapter}_${number}`);
                                                                localStorage.removeItem(`poem_${chapter}_${number}_time`);
                                                            }}
                                                        >
                                                            <div className={styles.poeticWordDetails}>
                                                                <FormatContent content={word.gloss} />
                                                            </div>
                                                        </EditableField>
                                                    ) : (
                                                        <div className={styles.poeticWordDetails}>
                                                            <FormatContent content={word.gloss} />
                                                        </div>
                                                    )
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {poemState.placeOfComp && (
                                    <div className={styles.detailItem}>
                                        <h3>COMPOSED AT</h3>
                                        <div className={styles.withEvidence}>
                                            <EvidenceDropdown 
                                                content = {poemState.placeOfComp}
                                                evidence = { isAdmin ? (
                                                    <EditableField
                                                        pnum={poemState.poemId}
                                                        field="compevidence"
                                                        value={poemState.placeOfComp_evidence}
                                                        label="Place of Composition Evidence"
                                                        onSaved={(field, newValue) => {
                                                            setPoemState(prev => ({ ...prev, placeOfComp_evidence: newValue }));
                                                            localStorage.removeItem(`poem_${chapter}_${number}`);
                                                            localStorage.removeItem(`poem_${chapter}_${number}_time`);
                                                        }}
                                                    >
                                                        <FormatContent content = {poemState.placeOfComp_evidence} />
                                                    </EditableField>
                                                ) : (
                                                    <FormatContent content = {poemState.placeOfComp_evidence} />
                                                )}
                                            />
                                            <button
                                                className={styles.viewOnMapButton}
                                                onClick={() => {
                                                    try {
                                                        const pnum = `${chapter.toString().padStart(2, '0')}${number.toString().padStart(2, '0')}`;
                                                        localStorage.setItem('highlightPoem', JSON.stringify({
                                                            place: poemState.placeOfComp,
                                                            pnum
                                                        }));
                                                    } catch (e) {
                                                        console.error('Could not set highlight data:', e);
                                                    }
                                                    window.location.href = ('/poem-map');
                                                }}
                                            >
                                                VIEW ON MAP
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {poemState.placeOfReceipt && (
                                    <div className={styles.detailItem}>
                                        <h3>RECEIVED AT</h3>
                                        <div className={styles.withEvidence}>
                                            <EvidenceDropdown 
                                                content={poemState.placeOfReceipt}
                                                evidence = { isAdmin ? (
                                                    <EditableField
                                                        pnum={poemState.poemId}
                                                        field="recevidence"
                                                        value={poemState.placeOfReceipt_evidence}
                                                        label="Place of Receipt Evidence"
                                                        onSaved={(field, newValue) => {
                                                            setPoemState(prev => ({ ...prev, placeOfReceipt_evidence: newValue }));
                                                            localStorage.removeItem(`poem_${chapter}_${number}`);
                                                            localStorage.removeItem(`poem_${chapter}_${number}_time`);
                                                        }}
                                                    >
                                                        <FormatContent content = {poemState.placeOfReceipt_evidence} />
                                                    </EditableField>
                                                ) : (
                                                    <FormatContent content = {poemState.placeOfReceipt_evidence} />
                                                )}
                                            />
                                            <button
                                                className={styles.viewOnMapButton}
                                                onClick={() => {
                                                    try {
                                                        const pnum = `${chapter.toString().padStart(2, '0')}${number.toString().padStart(2, '0')}`;
                                                        localStorage.setItem('highlightPoem', JSON.stringify({
                                                            place: poemState.placeOfReceipt,
                                                            pnum
                                                        }));
                                                    } catch (e) {
                                                        console.error('Could not set highlight data:', e);
                                                    }
                                                    window.location.href = ('/poem-map');
                                                }}
                                            >
                                                VIEW ON MAP
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {(poemState.spoken === 'true' || poemState.written === 'true') && (
                                    <div className={styles.detailItem}>
                                        <h3>SPOKEN OR WRITTEN</h3>
                                        <div className={styles.withEvidence}>
                                            <EvidenceDropdown 
                                                content={
                                                    <>
                                                    { isAdmin ? (
                                                        <EditableField
                                                            pnum={poemState.poemId}
                                                            field='spokenwritten'
                                                            value={spokenwritten}
                                                            label="Spoken Written"
                                                            multisel={true}
                                                            multiselOptions={[
                                                                'Spoken',
                                                                'Written'
                                                            ]}
                                                            onSaved={(field, newValue) => {
                                                            setPoemState(prev => ({
                                                                ...prev,
                                                                spoken: String(newValue.includes('Spoken')),
                                                                written: String(newValue.includes('Written')),
                                                            }));
                                                            localStorage.removeItem(`poem_${chapter}_${number}`);
                                                            localStorage.removeItem(`poem_${chapter}_${number}_time`);
                                                            }}
                                                        >
                                                        <>
                                                            {/* no data shown if no data is available */}
                                                            {poemState.spoken === 'true'  && <FormatContent content={ 'Is spoken' } />}
                                                            {poemState.written === 'true'  && <FormatContent content={ 'Is written' } />}
                                                        </>
                                                        </EditableField>
                                                    ) : (
                                                        <>
                                                            {/* no data shown if no data is available */}
                                                            {poemState.spoken === 'true'  && <FormatContent content={ 'Is spoken' } />}
                                                            {poemState.written === 'true'  && <FormatContent content={ 'Is written' } />}
                                                        </>
                                                    )}
                                                    </>
                                                }

                                                evidence = { isAdmin ? (
                                                    <EditableField
                                                        pnum={poemState.poemId}
                                                        field="spokenwrittenevidence"
                                                        value={poemState.spoken_or_written_evidence}
                                                        label="Spoken or Written Evidence"
                                                        onSaved={(field, newValue) => {
                                                            setPoemState(prev => ({ ...prev, [field]: newValue }));
                                                            localStorage.removeItem(`poem_${chapter}_${number}`);
                                                            localStorage.removeItem(`poem_${chapter}_${number}_time`);
                                                        }}
                                                    >
                                                        {poemState.spoken_or_written_evidence}
                                                    </EditableField>
                                                ) : (
                                                    poemState.spoken_or_written_evidence
                                                )}
                                            />
                                        </div>
                                    </div>
                                )}

                                {Array.isArray(poemState.tag) && poemState.tag.length > 0 && (
                                    <div className={styles.detailItem}>
                                        <h3>TAGS</h3>
                                        {isAdmin ? (
                                            <EditableField
                                                pnum={poemState.poemId}
                                                field="poemTypeAll"
                                                value={poemState.tag}
                                                label="Poem Type"
                                                multisel={true}
                                                multiselOptions={[
                                                    "Character Name Poem",
                                                    "Soliloquy",
                                                    "Proxy Poem",
                                                    "Group Poem",
                                                    "Reply Poem",
                                                    "Proffered Poem",
                                                    "Morning After Poem",
                                                    "Inset on the page by Waley",
                                                    "Omitted by Seidensticker",
                                                    "Bad Poems",
                                                    "Mourning Poem",
                                                    "Omitted By Waley",
                                                    "Contain_a_Pronoun",
                                                    "Contain_a_Pronoun",
                                                    "Contain_a_Person_Noun",
                                                    "Contain_a_Person_Noun",
                                                    "no reply",
                                                    "unmatched",
                                                    "Spirit Posession Poem"
                                                ]}
                                                onSaved={(field, newValue) => {
                                                const updatedTechniques = [
                                                    ['Proffered Poem', newValue.includes('Proffered Poem')],
                                                    ['Reply Poem', newValue.includes('Reply Poem')],
                                                    ['Soliloquy', newValue.includes('Soliloquy')],
                                                    ['Group Poem', newValue.includes('Group Poem')],
                                                    ['Character Name Poem', newValue.includes('Character Name Poem')],
                                                    ['Proxy Poem', newValue.includes('Proxy Poem')],
                                                    ['Morning After Poem', newValue.includes('Morning After Poem')],
                                                    ['Inset on the page by Waley', newValue.includes('Inset on the page by Waley')],
                                                    ['Omitted by Seidensticker', newValue.includes('Omitted by Seidensticker')],
                                                    ['Bad Poems', newValue.includes('Bad Poems')],
                                                    ['Mourning Poem', newValue.includes('Mourning Poem')],
                                                    ['Omitted By Waley', newValue.includes('Omitted By Waley')],
                                                    ['Contain_a_Pronoun', newValue.includes('Contain_a_Pronoun')],
                                                    ['Contain_a_Person_Noun', newValue.includes('Contain_a_Person_Noun')],
                                                    ['no reply', newValue.includes('no reply')],
                                                    ['unmatched', newValue.includes('unmatched')],
                                                    ['Spirit Posession Poem', newValue.includes('Spirit Posession Poem')],
                                                ];
                                                    setPoemState(prev => ({
                                                        ...prev,
                                                        tag: updatedTechniques
                                                    }));

                                                    localStorage.removeItem(`poem_${chapter}_${number}`);
                                                    localStorage.removeItem(`poem_${chapter}_${number}_time`);
                                                }}
                                            >
                                            <div className={styles.tagsList}>
                                                {poemState.tag.filter(tag => tag && tag[0] && tag[1]) // keep true tags
                                                .map((tag, idx) => (
                                                    <div key={idx} className={styles.tagRow}>
                                                        <EvidenceDropdown
                                                            content={tag[0]}     // the tag name
                                                            evidence={tag[2] || ''} // the evidence from TAGGED_AS edge (may be empty)
                                                        />
                                                    </div>
                                                ))}
                                            </div>
                                            </EditableField>
                                        ) : (
                                            <div className={styles.tagsList}>
                                                {poemState.tag.filter(tag => tag && tag[0] && tag[1]) // keep true tags
                                                .map((tag, idx) => (
                                                    <div key={idx} className={styles.tagRow}>
                                                        <EvidenceDropdown
                                                            content={tag[0]}     // the tag name
                                                            evidence={tag[2] || ''} // the evidence from TAGGED_AS edge (may be empty)
                                                        />
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* {poemState.tag 
                                    && (
                                        poemState.tag.some(item => item[0] === 'Character Name Poem' && item[1])
                                        || poemState.tag.some(item => item[0] === 'Chapter Title Poem' && item[1])
                                        || poemState.tag.some(item => item[0] === 'Morning After Poem' && item[1])
                                        || poemState.tag.some(item => item[0] === 'Proxy Poem' && item[1])
                                    )
                                    && (
                                        <div className={styles.detailItem}>
                                            <h3>TAGS</h3>
                                            {poemState.tag.map((tag, idx) => {
                                                if (tag[0] === 'Chapter Title Poem' && tag[1]) {
                                                    return <p key={idx}>Chapter Title Poem</p>;
                                                }
                                                if (tag[0] === 'Character Name Poem' && tag[1]) {
                                                    return <p key={idx}>Character Name Poem</p>;
                                                }
                                                if (tag[0] === 'Morning After Poem' && tag[1]) {
                                                    return <p key={idx}>Morning After Poem</p>;
                                                }
                                                if (tag[0] === 'Proxy Poem' && tag[1]) {
                                                    return <p key={idx}>Proxy Poem</p>;
                                                }
                                                return null;
                                            }).filter(Boolean)}
                                        </div>
                                )} */}

                                {/* {poemState.tag && poemState.tag.some(item => item[0] === 'Character Name Poem' && item[1]) && (
                                    <div className={styles.detailItem}>
                                        <h3>REPRESENTATIVE CHARACTER</h3>
                                        <FormatContent content={poemState.repCharacter} />
                                    </div>
                                )} */}
                                
                                {poemState.repliesToThis && poemState.repliesToThis.length > 0 && (
                                    <div className={styles.detailItem}>
                                        <h3>REPLY POEM</h3>
                                        <div className={styles.relatedPoemsContainer}>
                                            {poemState.repliesToThis.map((reply, idx) => (
                                                <a
                                                    key={idx}
                                                    href={`/poems/${parseInt(reply[0].substring(0, 2), 10)}/${parseInt(reply[0].substring(4, 6), 10)}`}
                                                    className={styles.relatedPoemLink}
                                                >
                                                    {reply}
                                                </a>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {poemState.replyPoems && poemState.replyPoems.length > 0 && (
                                    <div className={styles.detailItem}>
                                        <h3>REPLY TO</h3>
                                        <div className={styles.relatedPoemsContainer}>
                                            {poemState.replyPoems.map((reply, idx) => (
                                                <a
                                                    key={idx}
                                                    href={`/poems/${parseInt(reply[0].substring(0, 2), 10)}/${parseInt(reply[0].substring(4, 6), 10)}`}
                                                    className={styles.relatedPoemLink}
                                                >
                                                    {reply}
                                                </a>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                
                                {(isAdmin || (poemState.relWithEvidence && poemState.relWithEvidence.length > 0)) && (
                                    <div className={styles.detailItem}>
                                        <h3>INTERNAL ALLUSION</h3>
                                        <div className={styles.allusionContainer}>
                                            {(poemState.relWithEvidence || []).map((rel, idx) => (
                                                <div key={rel[0]} className={styles.allusionItem} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                                                    <div style={{ flex: 1 }}>
                                                        <EvidenceDropdown
                                                            content={
                                                                <a
                                                                    href={`/poems/${parseInt(rel[0].substring(0, 2), 10)}/${parseInt(rel[0].substring(4, 6), 10)}`}
                                                                    className={styles.relatedPoemLink}
                                                                >
                                                                    {rel[0]}
                                                                </a>
                                                            }
                                                            evidence={isAdmin ? (
                                                                <EditableField
                                                                    pnum={poemState.poemId}
                                                                    field="internalAllusionEvidence"
                                                                    extraPayload={{ targetPnum: rel[0] }}
                                                                    value={toEditorHtml(rel[1])}
                                                                    label="Internal Allusion Evidence"
                                                                    onSaved={(f, newValue) => {
                                                                        setPoemState(prev => ({
                                                                            ...prev,
                                                                            relWithEvidence: prev.relWithEvidence.map(r =>
                                                                                r[0] === rel[0] ? [r[0], stripP(newValue) ? newValue : null] : r
                                                                            ),
                                                                        }));
                                                                        clearPoemCache();
                                                                    }}
                                                                >
                                                                    {rel[1] ? <FormatContent content={rel[1]} /> : <em>(add evidence)</em>}
                                                                </EditableField>
                                                            ) : rel[1]}
                                                        />
                                                    </div>
                                                    {isAdmin && (
                                                        <DeleteButton
                                                            pnum={poemState.poemId}
                                                            field="internalAllusionDelete"
                                                            extraPayload={{ targetPnum: rel[0] }}
                                                            title="Remove internal allusion"
                                                            onDeleted={() => {
                                                                setPoemState(prev => ({
                                                                    ...prev,
                                                                    relWithEvidence: prev.relWithEvidence.filter(r => r[0] !== rel[0]),
                                                                }));
                                                                clearPoemCache();
                                                            }}
                                                        />
                                                    )}
                                                </div>
                                            ))}

                                            {isAdmin && (
                                                <EditableField
                                                    pnum={poemState.poemId}
                                                    field="internalAllusionAdd"
                                                    value=""
                                                    label="Internal Allusion"
                                                    datalistOptions={allPoems.filter(p =>
                                                        p !== poemState.poemId &&
                                                        !(poemState.relWithEvidence || []).some(r => r[0] === p)
                                                    )}
                                                    onSaved={(f, newValue) => {
                                                        const target = String(newValue).trim();
                                                        setPoemState(prev => ({
                                                            ...prev,
                                                            relWithEvidence: [...(prev.relWithEvidence || []), [target, null]],
                                                        }));
                                                        clearPoemCache();
                                                    }}
                                                >
                                                    <em>+ add internal allusion</em>
                                                </EditableField>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {poemState.groupPoems && poemState.groupPoems.length > 0 && (
                                    <div className={styles.detailItem}>
                                        <h3>GROUPED WITH</h3>
                                        <div className={styles.relatedPoemsContainer}>
                                            {poemState.groupPoems.map((group, idx) => (
                                                <a 
                                                    key={idx}
                                                    href={`/poems/${parseInt(group[0].substring(0, 2), 10)}/${parseInt(group[0].substring(4, 6), 10)}`}
                                                    className={styles.relatedPoemLink}
                                                >
                                                    {group}
                                                </a>
                                            ))}
                                        </div>
                                    </div>
                                )}           

                                {((poemState.source && poemState.source.length > 0) || isAdmin) && (
                                    <div className={styles.detailItem}>
                                        <h3>ALLUSION(S)</h3>
                                        {(poemState.source || []).map((source, idx) => {
                                            const shownTranslations = source.translation.filter(t => t[0] && t[1]);
                                            return (
                                                <div key={source.honka || idx} className={styles.allusionItem} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                                                    <div style={{ flex: 1 }}>
                                                        <div><strong>Original:</strong>
                                                            {renderAllusionField({ source, idx, field: 'allusionHonka', label: 'Original (kanji)', stateKey: 'honka' })}
                                                        </div>

                                                        {(isAdmin || source.romaji) && (
                                                            <div><strong>Romaji:</strong>
                                                                {renderAllusionField({ source, idx, field: 'allusionRomaji', label: 'Romaji', stateKey: 'romaji' })}
                                                            </div>
                                                        )}

                                                        {(isAdmin || source.poet) && (
                                                            <div><strong>Poet:</strong>
                                                                {renderAllusionField({ source, idx, field: 'allusionPoet', label: 'Poet', stateKey: 'poet', datalistOptions: availablePeople })}
                                                            </div>
                                                        )}

                                                        {(isAdmin || (source.entries ?? []).length > 0) && (
                                                            <div><strong>Source:</strong>
                                                                {(source.entries ?? []).map((en, eIdx) => (
                                                                    <div key={eIdx} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                                        <span>{en.title}</span>
                                                                        {isAdmin ? (
                                                                            <>
                                                                                <EditableField
                                                                                    pnum={poemState.poemId}
                                                                                    extraPayload={{ honka: source.honka, sourceTitle: en.title, oldOrder: en.order }}
                                                                                    field="allusionOrder"
                                                                                    value={en.order}
                                                                                    label={`Order in ${en.title}`}
                                                                                    onSaved={(f, newValue) => {
                                                                                        updateAllusion(idx, {
                                                                                            entries: source.entries.map((x, i) =>
                                                                                                i === eIdx ? { ...x, order: stripP(newValue) } : x
                                                                                            ),
                                                                                        });
                                                                                        clearPoemCache();
                                                                                    }}
                                                                                >
                                                                                    {en.order
                                                                                        ? <span>{en.order}</span>
                                                                                        : <em className={styles.addPrompt} style={{ opacity: 0.6 }}>+ add order</em>}
                                                                                </EditableField>
                                                                                <DeleteButton
                                                                                    pnum={poemState.poemId}
                                                                                    field="allusionSourceDelete"
                                                                                    extraPayload={{ honka: source.honka, sourceTitle: en.title }}
                                                                                    title="Remove source"
                                                                                    onDeleted={() => {
                                                                                        updateAllusion(idx, { entries: source.entries.filter((_, i) => i !== eIdx) });
                                                                                        clearPoemCache();
                                                                                    }}
                                                                                />
                                                                            </>
                                                                        ) : (
                                                                            en.order && <span>{en.order}</span>
                                                                        )}
                                                                    </div>
                                                                ))}
                                                                {isAdmin && (
                                                                    <EditableField
                                                                        pnum={poemState.poemId}
                                                                        field="allusionSourceAdd"
                                                                        extraPayload={{ honka: source.honka }}
                                                                        value=""
                                                                        label="Source"
                                                                        datalistOptions={availableSources}
                                                                        onSaved={(f, newValue) => {
                                                                            updateAllusion(idx, {
                                                                                entries: [...(source.entries ?? []), { title: String(newValue).trim(), order: '' }],
                                                                            });
                                                                            clearPoemCache();
                                                                        }}
                                                                    >
                                                                        <em className={styles.addPrompt} style={{ opacity: 0.6 }}>+ add source</em>
                                                                    </EditableField>
                                                                )}
                                                            </div>
                                                        )}
                                                        {(isAdmin || shownTranslations.length > 0) && (
                                                            <div className={styles.allusionTranslations}>
                                                                <strong>Translations:</strong>
                                                                {source.translation.map((trans, tIdx) => {
                                                                    if (!trans[0] || !trans[1]) return null;
                                                                    return (
                                                                        <div key={tIdx} className={styles.translationItem}>
                                                                            <p className={styles.source_translatorName}>{trans[0] + ': '}</p>
                                                                            {isAdmin ? (
                                                                                <EditableField
                                                                                    pnum={poemState.poemId}
                                                                                    extraPayload={{ honka: source.honka, translator: trans[0] }}
                                                                                    field="allusionTranslation"
                                                                                    value={trans[1]}
                                                                                    label={`${trans[0]} translation`}
                                                                                    onSaved={(f, newValue) => {
                                                                                        updateAllusion(idx, {
                                                                                            translation: source.translation.map((t, i) =>
                                                                                                i === tIdx ? [t[0], newValue] : t
                                                                                            ),
                                                                                        });
                                                                                        clearPoemCache();
                                                                                    }}
                                                                                >
                                                                                    <FormatContent content={trans[1]} />
                                                                                </EditableField>
                                                                            ) : (
                                                                                <FormatContent content={trans[1]} />
                                                                            )}
                                                                            {isAdmin && (
                                                                                <DeleteButton
                                                                                    pnum={poemState.poemId}
                                                                                    field="allusionTranslationDelete"
                                                                                    extraPayload={{ honka: source.honka, translator: trans[0] }}
                                                                                    title="Remove translation"
                                                                                    onDeleted={() => {
                                                                                        updateAllusion(idx, {
                                                                                            translation: source.translation.filter((_, i) => i !== tIdx),
                                                                                        });
                                                                                        clearPoemCache();
                                                                                    }}
                                                                                />
                                                                            )}
                                                                        </div>
                                                                    );
                                                                })}

                                                                {isAdmin && (
                                                                    <>
                                                                        <EditableField
                                                                            pnum={poemState.poemId}
                                                                            field="allusionTranslatorPick"
                                                                            value=""
                                                                            label="Translator"
                                                                            datalistOptions={availablePeople.filter(
                                                                                n => !source.translation.some(([who, txt]) => who === n && txt)
                                                                            )}
                                                                            skipSave
                                                                            onSaved={(f, name) => setNewTransFor({ honka: source.honka, translator: String(name).trim() })}
                                                                        >
                                                                            <em className={styles.addPrompt} style={{ opacity: 0.6 }}>+ add translation</em>
                                                                        </EditableField>

                                                                        {newTransFor?.honka === source.honka && newTransFor.translator && (
                                                                            <EditableField
                                                                                key={newTransFor.translator}
                                                                                pnum={poemState.poemId}
                                                                                field="allusionTranslationAdd"
                                                                                extraPayload={{ honka: source.honka, translator: newTransFor.translator }}
                                                                                value=""
                                                                                label={`${newTransFor.translator} translation`}
                                                                                required
                                                                                autoOpen
                                                                                onClose={() => setNewTransFor(null)}
                                                                                onSaved={(f, newValue) => {
                                                                                    updateAllusion(idx, {
                                                                                        translation: [...source.translation.filter(t => t[0] && t[1]), [newTransFor.translator, newValue]],
                                                                                    });
                                                                                    setNewTransFor(null);
                                                                                    clearPoemCache();
                                                                                }}
                                                                            >
                                                                                <span />
                                                                            </EditableField>
                                                                        )}
                                                                    </>
                                                                )}
                                                            </div>
                                                        )}

                                                        {(isAdmin || stripP(source.notes)) && (
                                                            <div><strong>Notes:</strong>
                                                                {renderAllusionField({ source, idx, field: 'allusionNotes', label: 'Notes', stateKey: 'notes', keepHtml: true })}
                                                            </div>
                                                        )}
                                                    </div>

                                                    {isAdmin && (
                                                        <DeleteButton
                                                            pnum={poemState.poemId}
                                                            field="allusionDelete"
                                                            extraPayload={{ honka: source.honka }}
                                                            title="Remove allusion"
                                                            onDeleted={() => {
                                                                setPoemState(prev => ({
                                                                    ...prev,
                                                                    source: prev.source.filter((_, i) => i !== idx),
                                                                }));
                                                                clearPoemCache();
                                                            }}
                                                        />
                                                    )}
                                                </div>
                                            );
                                        })}

                                        {isAdmin && (
                                            <EditableField
                                                pnum={poemState.poemId}
                                                field="allusionAdd"
                                                value=""
                                                label="Allusion (Kanji)"
                                                required
                                                onSaved={(f, newValue) => {
                                                    const honka = stripP(newValue).replace(/\s+/g, ' ');
                                                    setPoemState(prev => ({
                                                        ...prev,
                                                        source: [...prev.source, {
                                                            id: prev.source.length, honka, source: '', romaji: '', poet: '',
                                                            order: '', translation: [], notes: '', sourceList: [], entries: [],
                                                        }],
                                                    }));
                                                    clearPoemCache();
                                                }}
                                            >
                                                <em className={styles.addPrompt} style={{ opacity: 0.6 }}>+ add allusion</em>
                                            </EditableField>
                                        )}
                                    </div>
                                )}
                                {poemState.furtherReadings && poemState.furtherReadings.length > 0 && (
                                    <div className={styles.detailItem}>
                                        <h3>FURTHER READING</h3>
                                        {poemState.furtherReadings
                                            .filter((item, index, self) => 
                                                index === self.findIndex(t => t.title === item.title)
                                            )
                                            .map((furtherReading, idx) => (
                                                <p key={idx} className={styles.readingText}>
                                                    {furtherReading.title}
                                                </p>
                                            ))}
                                    </div>
                                )}
                                    <div className={styles.contributorsSection}>
                                        <h3>CONTRIBUTORS</h3>
                                        <ContributorView
                                        pageType="poem"
                                        identifier={`${chapter}-${number}`}
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Discussion Panel */}
                            <div className={styles.analysisPanel}>
                                <div className={styles.panelHeader} onClick={() => togglePanel('discussion')}>
                                    <h2>DISCUSSION</h2>
                                    <div className={`${styles.toggleArrow} ${expandedPanels.discussion ? styles.arrowExpanded : styles.arrowCollapsed}`}>
                                        ▼
                                    </div>
                                </div>
                                <div className={`${styles.panelContent} ${expandedPanels.discussion ? styles.expanded : styles.collapsed}`}>
                                <DiscussionArea 
                                    pageType="poem"
                                    identifier={`${chapter}-${number}`}
                                />
                                </div>
                            </div>

                            {/* User Notes Panel */}
                            <div className={styles.analysisPanel}>
                                <div className={styles.panelHeader} onClick={() => togglePanel('notes')}>
                                    <h2>USER NOTES</h2>
                                    <div className={`${styles.toggleArrow} ${expandedPanels.notes ? styles.arrowExpanded : styles.arrowCollapsed}`}>
                                        ▼
                                    </div>
                                </div>
                                <div className={`${styles.panelContent} ${expandedPanels.notes ? styles.expanded : styles.collapsed}`}>
                                <NotesArea 
                                    pageType="poem"
                                    identifier={`${chapter}-${number}`}
                                />
                                </div>
                            </div>
                        </div>

                    {/* Right Side - Translations */}
                    <div className={styles.translationsRight}>
                    <h2 className={styles.translationsHeader}>TRANSLATIONS</h2>
                    
                    {translators.map(({ name, fullName }) => {
                        const text = getTransText(name);
                        if (!text) return null;
                        return (
                            <div key={name} className={styles.translationCard}>
                                <div className={styles.translationContent}>
                                    {isAdmin ? (
                                        <EditableField
                                            pnum={poemState.poemId}
                                            field="poemTranslation"
                                            required
                                            extraPayload={{ translator: name }}
                                            value={toEditorHtml(text)}
                                            label={`${name} Translation`}
                                            onSaved={(f, newValue) => saveTranslation(name, newValue)}
                                        >
                                            {text ? <FormatContent content={text} /> : <em>+ Add {name} translation</em>}
                                        </EditableField>
                                    ) : (
                                        text && <FormatContent content={text} />
                                    )}
                                </div>
                                <div className={styles.translationMeta}>
                                    <SpeakerAddresseeInfo
                                        speaker={poemState.speaker}
                                        addressee={poemState.addressee}
                                        poemId={poemState.poemId}
                                    />
                                    <a href={`/translators/${encodeURIComponent(fullName)}`} className={styles.translatorName}>
                                        {name.toUpperCase()}
                                    </a>
                                </div>
                            </div>
                        );
                    })}
                    
                    {/* Original Text */}
                    <div className={styles.translationCard}>
                        <div className={styles.translationContent}>
                            <p className={styles.originalJapanese}>{poemState.JPRM[0]}</p>
 
                            <p className={styles.originalRomaji}>{poemState.JPRM[1]}</p>
                        </div>
                        <div className={styles.translationMeta}>
                            <SpeakerAddresseeInfo 
                                speaker={poemState.speaker}
                                addressee={poemState.addressee}
                                poemId={poemState.poemId}
                            />
                            <div className={styles.translatorName}>ORIGINAL</div>
                        </div>
                    </div>
                    
                    {/* Other Translations */}
                    {poemState.otherTranslations && Array.isArray(poemState.otherTranslations) && 
                    poemState.otherTranslations.length > 0 && 
                    poemState.otherTranslations.map((otherTrans, index) => (
                        <div key={`other-trans-${index}`} className={styles.translationCard} style={{ '--translator-color': '#9c907d' }}>
                            <div className={styles.translationContent}>
                                {typeof otherTrans.translation === 'string' && 
                                otherTrans.translation.trim() !== '' && (
                                    <FormatContent content={otherTrans.translation} />
                                )}
                            </div>
                            <div className={styles.translationMeta}>
                                <SpeakerAddresseeInfo 
                                    speaker={poemState.speaker}
                                    addressee={poemState.addressee}
                                    poemId={poemState.poemId}
                                />
                                <div 
                                    className={styles.translatorName} 
                                    style={{ backgroundColor: 'rgba(156, 144, 125, 0.66)' }}
                                >
                                    {otherTrans.name ? otherTrans.name.toUpperCase() : 'OTHER TRANSLATOR'}
                                </div>
                            </div>
                        </div>
                    ))}

                    <TransDisplay
                        pageType="poem"
                        identifier={`${chapter}-${number}`}
                        refreshSignal={userTranslationRefresh}
                    />
                    
                    {/* User Translation Input */}
                    <div className={styles.translationCard}>
                        <div className={styles.translationContent}>
                            <TransSubmit
                                pageType="poem"
                                identifier={`${chapter}-${number}`}
                                poemId={poemState.poemId}
                                translators={translators}
                                currentTrans={poemState.trans}
                                onTranslatorSaved={saveTranslation}
                                onTranslatorDeleted={removeTranslation}
                                onTranslatorsChanged={loadTranslators}
                                //onUserTranslationSubmitted={() => setUserTranslationRefresh(value => value + 1)}
                            />
                        </div>
                        <div className={styles.translationMeta}>
                            <SpeakerAddresseeInfo 
                                speaker={poemState.speaker}
                                addressee={poemState.addressee}
                                poemId={poemState.poemId}
                            />
                            <div className={styles.translatorName}>YOURS</div>
                        </div>
                    </div>
                </div>
            </div>
            </section>
        </div>
    );
};

export default PoemDisplay;