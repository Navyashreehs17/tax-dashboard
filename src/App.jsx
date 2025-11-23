import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { LucideFilter, LucideLoader2, LucideArrowLeft, LucidePencil, LucideEdit } from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken } from 'firebase/auth';

// --- CONFIGURATION ---
const TAXES_API = 'https://685013d7e7c42cfd17974a33.mockapi.io/taxes';
const COUNTRIES_API = 'https://685013d7e7c42cfd17974a33.mockapi.io/countries';
const MAX_RETRIES = 5;

// Define custom Neumorphism colors
const NEU_BG_START = '#ddf0e8'; 
const NEU_BG_END = '#fde5f0'; 
const NEU_BUTTON_GRADIENT = 'linear-gradient(145deg, #f0f8f5, #fef0f5)';
const NEU_DROPDOWN_GRADIENT = 'linear-gradient(145deg, #f5faf8, #fef5f8)';
const NEU_ROW_GRADIENT_START = '#f0f9f5';
const NEU_ROW_GRADIENT_END = '#fef2f6';

// --- FIREBASE BOILERPLATE (MANDATORY FOR CANVAS ENVIRONMENT) ---
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {};
const app = Object.keys(firebaseConfig).length > 0 ? initializeApp(firebaseConfig) : null;
const auth = app ? getAuth(app) : null;

// --- UTILITY FUNCTIONS ---

// API Fetching with Retry Logic
const fetchWithRetry = async (url, options = {}, retries = 0) => {
  try {
    const response = await fetch(url, options);
    if (!response.ok) {
      if (response.status === 429 && retries < MAX_RETRIES) {
        const delay = Math.pow(2, retries) * 1000;
        console.warn(`Rate limit exceeded. Retrying in ${delay / 1000}s...`);
        await new Promise(resolve => setTimeout(resolve, delay));
        return fetchWithRetry(url, options, retries + 1);
      }
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
    return response.json();
  } catch (error) {
    if (retries < MAX_RETRIES) {
      const delay = Math.pow(2, retries) * 1000;
      console.warn(`Fetch error (${error.message}). Retrying in ${delay / 1000}s...`);
      await new Promise(resolve => setTimeout(resolve, delay));
      return fetchWithRetry(url, options, retries + 1);
    }
    throw new Error(`Failed to fetch data after ${MAX_RETRIES} attempts: ${error.message}`);
  }
};

// API Update Logic
const handleUpdate = async (updatedItem) => {
  try {
    const response = await fetchWithRetry(`${TAXES_API}/${updatedItem.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedItem),
    });

    if (!response) {
      throw new Error('Update failed.');
    }
    return true; // Success
  } catch (e) {
    console.error('Update API Error:', e);
    console.error('Error saving data. Please check the console for details.'); 
    return false;
  }
};

// --- COMPONENTS ---

/**
 * Country Filter Dropdown Component (Neumorphic Style)
 */
const CountryFilter = ({ uniqueValues, selectedValues, setSelectedValues }) => {
  const [isOpen, setIsOpen] = useState(false);

  const handleCheckboxChange = (value) => {
    const currentValues = Array.isArray(selectedValues) ? selectedValues : [];
    if (currentValues.includes(value)) {
      setSelectedValues(currentValues.filter(v => v !== value));
    } else {
      setSelectedValues([...currentValues, value]);
    }
  };

  // Neumorphic Dropdown Shadow/Background
  const dropdownStyle = {
    borderRadius: '16px',
    boxShadow: '-4px -4px 8px rgba(255, 255, 255, 0.8), 4px 4px 12px rgba(0, 0, 0, 0.15)',
    background: NEU_DROPDOWN_GRADIENT,
  };
  
  // Neumorphic Button Shadow
  const buttonBoxShadow = isOpen
    ? 'inset 2px 2px 4px rgba(0, 0, 0, 0.1), inset -2px -2px 4px rgba(255, 255, 255, 0.7)'
    : '2px 2px 4px rgba(0, 0, 0, 0.08), -2px -2px 4px rgba(255, 255, 255, 0.9)';

  return (
    <div className="relative inline-block text-left ml-2">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`p-1.5 rounded-full transition-all focus:outline-none`}
        aria-expanded={isOpen}
        aria-label="Filter by Country"
        style={{
          background: NEU_BUTTON_GRADIENT,
          boxShadow: buttonBoxShadow,
        }}
        onMouseEnter={(e) => {
          if (!isOpen) e.currentTarget.style.boxShadow = 'inset 2px 2px 4px rgba(0, 0, 0, 0.1), inset -2px -2px 4px rgba(255, 255, 255, 0.7)';
        }}
        onMouseLeave={(e) => {
          if (!isOpen) e.currentTarget.style.boxShadow = buttonBoxShadow;
        }}
      >
        <LucideFilter className="w-4 h-4 text-indigo-600" />
      </button>

      {isOpen && (
        <div 
          className="absolute right-0 mt-2 w-56 z-20 py-2 max-h-80 overflow-y-auto"
          style={dropdownStyle}
          // Close dropdown on click outside
          onBlur={() => setIsOpen(false)} 
        >
          <div className="px-3 py-2 border-b border-slate-200/50">
            <p className="text-slate-900 text-xs uppercase tracking-wide font-semibold">Filter by Country</p>
          </div>
          {uniqueValues.map(value => (
            <label
              key={value}
              className="flex items-center px-4 py-2.5 cursor-pointer transition-all hover:bg-white/40"
            >
              <input
                type="checkbox"
                checked={selectedValues.includes(value)}
                onChange={() => handleCheckboxChange(value)}
                className="w-4 h-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500 focus:ring-2"
              />
              <span className="ml-3 text-slate-700 text-sm">{value}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
};


/**
 * Edit Full Page View Component (Neumorphic Style)
 */
const EditPage = ({ item, countriesList, onSaveSuccess, onCancel }) => {
  const [name, setName] = useState(item.entity || '');
  const [country, setCountry] = useState(item.country || '');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (!name || !country) {
      setError('Name and Country are required fields.');
      return;
    }
    setError('');
    setIsSaving(true);

    const updatedData = { ...item, entity: name, country: country };
    const success = await handleUpdate(updatedData);

    setIsSaving(false);
    if (success) {
      onSaveSuccess();
    }
  };

  const isFormValid = name && country;

  // Neumorphic background for the full page
  const pageBackground = `bg-gradient-to-br from-[#c5e4d9] to-[#f5c5d8]`;
  
  // Neumorphic card shadow
  const cardStyle = {
    borderRadius: '24px',
    boxShadow: '-8px -8px 16px rgba(255, 255, 255, 0.4), 8px 8px 24px rgba(0, 0, 0, 0.1)',
    background: `linear-gradient(145deg, ${NEU_BG_START}, ${NEU_BG_END})`,
  };

  return (
    <div className={`min-h-screen ${pageBackground} p-4 sm:p-8 font-sans`}>
      <div className="max-w-4xl mx-auto">
        
        {/* Header with Back Button (Adapted for Neumorphism BG) */}
        <header className="py-4 mb-6 flex items-center justify-between border-b border-slate-300">
          <button 
            onClick={onCancel} 
            className="flex items-center text-slate-700 hover:text-indigo-600 transition font-semibold text-lg p-2 rounded-lg hover:bg-white/50"
            disabled={isSaving}
          >
            <LucideArrowLeft size={20} className="mr-2" />
            Back to Dashboard
          </button>
          <h1 className="text-3xl font-extrabold text-indigo-950 tracking-tight">Edit Customer</h1>
          <div className="w-48"></div> {/* Spacer for symmetry */}
        </header>

        {/* Edit Form Card (Neumorphic Style) */}
        <div 
          className="max-w-xl mx-auto p-8 transform transition-transform duration-500 ease-out animate-in slide-in-from-bottom-2"
          style={cardStyle}
        >
          <h2 className="text-xl font-semibold mb-6 text-indigo-950 border-b border-slate-300 pb-2">Record ID: <span className="text-indigo-700 font-mono">{item.id}</span></h2>
          
          {error && <p className="text-sm text-red-600 bg-red-100 p-3 rounded-lg border border-red-300 mb-4">{error}</p>}
          
          <div className="space-y-6">
            <div>
              <label htmlFor="name" className="block text-sm font-bold text-slate-700 mb-1">
                Name <span className="text-red-500">*</span>
              </label>
              <input
                id="name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                // Neumorphic Input style (subtle inset shadow on focus)
                className="w-full p-3 border border-slate-300 rounded-lg transition duration-200 shadow-inner text-slate-900 font-medium placeholder-slate-400 focus:outline-none"
                style={{
                  boxShadow: 'inset 2px 2px 4px rgba(0, 0, 0, 0.1)',
                  background: 'linear-gradient(145deg, #f0f8f5, #fef0f5)',
                }}
                placeholder="Enter customer name"
              />
            </div>

            <div>
              <label htmlFor="country" className="block text-sm font-bold text-slate-700 mb-1">
                Country <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <select
                  id="country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  // Neumorphic Select style
                  className="appearance-none w-full p-3 border border-slate-300 rounded-lg pr-10 transition duration-200 shadow-inner cursor-pointer text-slate-900 font-medium focus:outline-none"
                  style={{
                    boxShadow: 'inset 2px 2px 4px rgba(0, 0, 0, 0.1)',
                    background: 'linear-gradient(145deg, #f0f8f5, #fef0f5)',
                  }}
                >
                  <option value="" disabled>Select a country</option>
                  {countriesList.map((c, index) => (
                    <option key={index} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-500">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-slate-300 flex justify-end space-x-4">
            <button
              onClick={onCancel}
              className="px-6 py-2 text-slate-700 rounded-lg transition duration-150 font-medium shadow-md hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
              style={{
                background: NEU_BUTTON_GRADIENT,
                boxShadow: '3px 3px 6px rgba(0, 0, 0, 0.1), -3px -3px 6px rgba(255, 255, 255, 0.9)',
              }}
              disabled={isSaving}
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className={`px-8 py-2 text-white font-bold rounded-lg transition duration-200 shadow-xl flex items-center justify-center focus:outline-none focus:ring-4 focus:ring-indigo-300`}
              style={{
                background: isFormValid && !isSaving ? '#4F46E5' : '#818CF8', // Tailwind Indigo-600
                boxShadow: isFormValid && !isSaving ? '0 4px 12px rgba(79, 70, 229, 0.4)' : 'none',
              }}
              disabled={!isFormValid || isSaving}
            >
              {isSaving ? (
                <LucideLoader2 className="animate-spin h-5 w-5 mr-2" />
              ) : null}
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Dashboard Table View Component (Neumorphic Style)
 */
const DashboardView = ({ 
  taxesData, 
  setPage, 
  setEditingItemId 
}) => {
  const [countryFilters, setCountryFilters] = useState([]); 

  const filteredData = useMemo(() => {
    if (countryFilters.length === 0) {
      return taxesData;
    }
    return taxesData.filter(item => countryFilters.includes(item.country));
  }, [taxesData, countryFilters]);

  const uniqueCountries = useMemo(() => {
    return Array.from(new Set(taxesData.map(item => item.country).filter(Boolean))).sort();
  }, [taxesData]);

  const headers = [
    { key: 'entity', label: 'Entity' },
    { key: 'gender', label: 'Gender' },
    { key: 'requestDate', label: 'Request Date' },
    { key: 'country', label: 'Country', filterable: true },
    { key: 'actions', label: 'Edit' },
  ];

  const renderCell = (item, key) => {
    switch (key) {
      case 'entity':
        return <span className="text-indigo-700 font-semibold hover:underline cursor-pointer transition-colors">{item.entity}</span>;
      case 'gender':
        let gender = item.gender || 'Unknown';
        let styleProps;
        let icon;

        // Apply distinct Neumorphic badge styles
        if (gender.toLowerCase() === 'male') {
          styleProps = {
            background: 'linear-gradient(145deg, #f0fdfa, #cffafe)',
            boxShadow: '2px 2px 4px rgba(6, 182, 212, 0.1), -1px -1px 3px rgba(255, 255, 255, 0.8)',
            color: '#0891B2', // Cyan-700
          };
          icon = '♂';
        } else if (gender.toLowerCase() === 'female') {
          styleProps = {
            background: 'linear-gradient(145deg, #fff5f5, #ffe4e6)',
            boxShadow: '2px 2px 4px rgba(225, 29, 72, 0.1), -1px -1px 3px rgba(255, 255, 255, 0.8)',
            color: '#E11D48', // Rose-700
          };
          icon = '♀';
        } else {
          styleProps = {
            background: 'linear-gradient(145deg, #f9fafb, #e5e7eb)',
            boxShadow: '2px 2px 4px rgba(0, 0, 0, 0.05), -1px -1px 3px rgba(255, 255, 255, 0.8)',
            color: '#4B5563', // Gray-600
          };
          icon = '•';
        }
        
        return (
          <span 
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-sm w-24 font-medium"
            style={styleProps}
          >
            <span style={{ fontSize: '1.1em' }}>{icon}</span>
            {gender}
          </span>
        );
      case 'requestDate':
        try {
          const date = new Date(item.requestDate);
          if (isNaN(date.getTime())) return item.requestDate;
          return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        } catch {
          return item.requestDate;
        }
      case 'country':
        return item.country;
      case 'actions':
        // Neumorphic Edit Button Style
        const editButtonStyle = {
          background: NEU_BUTTON_GRADIENT,
          boxShadow: '3px 3px 8px rgba(0, 0, 0, 0.1), -3px -3px 8px rgba(255, 255, 255, 0.9)',
        };
        const editButtonHoverStyle = 'inset 2px 2px 6px rgba(0, 0, 0, 0.1), inset -2px -2px 6px rgba(255, 255, 255, 0.8)';
        
        return (
          <button
            onClick={() => {
              setEditingItemId(item.id);
              setPage('edit');
            }}
            className="w-10 h-10 rounded-full transition-all flex items-center justify-center focus:outline-none"
            style={editButtonStyle}
            onMouseEnter={(e) => { e.currentTarget.style.boxShadow = editButtonHoverStyle; }}
            onMouseLeave={(e) => { e.currentTarget.style.boxShadow = editButtonStyle.boxShadow; }}
          >
            <LucidePencil className="w-4 h-4 text-indigo-700" />
          </button>
        );
      default:
        return item[key];
    }
  };

  // Neumorphic Card Style
  const containerStyle = {
    borderRadius: '32px',
    boxShadow: '-8px -8px 16px rgba(255, 255, 255, 0.4), 8px 8px 24px rgba(0, 0, 0, 0.1)',
    background: `linear-gradient(145deg, ${NEU_BG_START}, ${NEU_BG_END})`,
  };
  
  // Table Header Row Style
  const headerRowStyle = {
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.06), inset 0 -2px 6px rgba(255, 255, 255, 0.5)',
    background: `linear-gradient(90deg, #c5e4d9, #f5c5d8)`, // Lighter gradient for header
  };
  
  // Table Data Row Style
  const dataRowStyle = {
    boxShadow: 'inset 0 2px 4px rgba(0, 0, 0, 0.04)',
    background: `linear-gradient(90deg, ${NEU_ROW_GRADIENT_START}, ${NEU_ROW_GRADIENT_END})`,
  };


  return (
    <div className={`min-h-screen bg-gradient-to-br from-[#c5e4d9] to-[#f5c5d8] p-4 sm:p-8 font-sans`}>
      <div className="max-w-7xl mx-auto">
        
        {/* Header */}
        <div className="mb-8 p-4">
          <h1 className="text-4xl font-extrabold text-indigo-950 tracking-tight">Tax Entities Dashboard</h1>
          <p className="text-base text-slate-700 mt-1">Manage and edit customer tax information in real-time. Showing {filteredData.length} of {taxesData.length} Records.</p>
        </div>

        {/* Table Card - Neumorphic Design */}
        <div style={containerStyle} className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="sticky top-0 z-10">
                <tr style={headerRowStyle}>
                  {headers.map(header => (
                    <th
                      key={header.key}
                      className="px-6 py-6 text-left text-sm font-bold uppercase tracking-wider text-slate-700"
                    >
                      <div className="flex items-center whitespace-nowrap">
                        {header.label}
                        {header.filterable && (
                          <CountryFilter 
                            uniqueValues={uniqueCountries}
                            selectedValues={countryFilters}
                            setSelectedValues={setCountryFilters}
                          />
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredData.map((item) => (
                  <tr 
                    key={item.id}
                    style={dataRowStyle}
                    className="transition-all hover:brightness-105" // Add subtle hover
                  >
                    {headers.map(header => (
                      <td
                        key={header.key}
                        className="px-6 py-5 text-slate-700"
                      >
                        {renderCell(item, header.key)}
                      </td>
                    ))}
                  </tr>
                ))}
                {filteredData.length === 0 && (
                  <tr>
                    <td colSpan={headers.length} className="px-6 py-10 text-center text-slate-600 text-base italic">
                      No customers match the current filter criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};


/**
 * Main Application Component (Router and State Management)
 */
export const App = () => {
  const [taxesData, setTaxesData] = useState([]);
  const [countriesList, setCountriesList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  
  // State for simple routing (Dashboard or Edit Page)
  const [page, setPage] = useState('dashboard'); // 'dashboard' | 'edit'
  const [editingItemId, setEditingItemId] = useState(null); 

  // --- 1. Firebase Auth (Essential for environment) ---
  useEffect(() => {
    const initializeAuth = async () => {
      if (auth) {
        try {
          if (typeof __initial_auth_token !== 'undefined') {
            await signInWithCustomToken(auth, __initial_auth_token);
          } else {
            await signInAnonymously(auth);
          }
          setIsAuthReady(true);
        } catch (e) {
          console.error('Firebase Auth failed:', e);
          setIsAuthReady(true);
        }
      } else {
        setIsAuthReady(true);
      }
    };
    initializeAuth();
  }, []);

  // --- 2. Data Fetching ---
  const fetchTaxesAndCountries = useCallback(async () => {
    if (!isAuthReady) return;

    setIsLoading(true);
    setError(null);
    try {
      const [taxesResponse, countriesResponse] = await Promise.all([
        fetchWithRetry(TAXES_API),
        fetchWithRetry(COUNTRIES_API),
      ]);

      setTaxesData(taxesResponse);
      setCountriesList(countriesResponse.map(c => c.name).sort()); // Sort countries list
    } catch (e) {
      console.error("Data fetching error:", e);
      setError("Failed to load dashboard data.");
    } finally {
      setIsLoading(false);
    }
  }, [isAuthReady]);

  useEffect(() => {
    fetchTaxesAndCountries();
  }, [fetchTaxesAndCountries]);

  // --- 3. Loading/Error States ---
  if (!isAuthReady || isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-[#c5e4d9] to-[#f5c5d8]">
        <LucideLoader2 className="animate-spin h-8 w-8 text-indigo-700" />
        <p className="ml-3 text-lg font-medium text-slate-700">Loading Dashboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-red-50 text-red-700 p-8">
        <p className="text-lg font-medium">{error}</p>
      </div>
    );
  }

  // --- 4. Content Router ---
  const editingItem = taxesData.find(item => item.id === editingItemId);

  const handleEditSaveSuccess = () => {
    // Navigate back to the dashboard and trigger a data refresh
    setPage('dashboard');
    setEditingItemId(null);
    fetchTaxesAndCountries();
  };

  const handleEditCancel = () => {
    setPage('dashboard');
    setEditingItemId(null);
  };
  
  switch (page) {
    case 'edit':
      if (!editingItem) {
        return (
          <div className="p-8 text-center bg-gradient-to-br from-[#c5e4d9] to-[#f5c5d8] min-h-screen">
             <p className="text-red-700 text-lg">Error: Customer not found.</p>
             <button onClick={handleEditCancel} className="mt-4 text-indigo-600 hover:underline">Go back to Dashboard</button>
          </div>
        );
      }
      return (
        <EditPage
          item={editingItem}
          countriesList={countriesList}
          onSaveSuccess={handleEditSaveSuccess}
          onCancel={handleEditCancel}
        />
      );

    case 'dashboard':
    default:
      return (
        <DashboardView
          taxesData={taxesData}
          setPage={setPage}
          setEditingItemId={setEditingItemId}
        />
      );
  }
};

export default App;