
import React, { useRef, useState } from 'react';
import { Upload, CheckCircle2, Loader2, FileSpreadsheet } from 'lucide-react';
import * as XLSX from 'xlsx';

interface FileUploadProps {
  label: string;
  onDataLoaded: (data: string) => void;
  icon?: React.ReactNode;
  isLoaded?: boolean;
}

const FileUpload: React.FC<FileUploadProps> = ({ label, onDataLoaded, icon, isLoaded }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number>(0);
  const [isUploading, setIsUploading] = useState<boolean>(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setIsUploading(true);
      setProgress(0);
      
      const fileName = file.name.toLowerCase();
      const isExcel = fileName.endsWith('.xlsx') || fileName.endsWith('.xls');

      if (isExcel) {
        const reader = new FileReader();
        reader.onprogress = (event) => {
          if (event.lengthComputable) {
            setProgress(Math.round((event.loaded / event.total) * 100));
          }
        };
        reader.onload = (event) => {
          try {
            const data = new Uint8Array(event.target?.result as ArrayBuffer);
            const workbook = XLSX.read(data, { type: 'array' });
            const firstSheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[firstSheetName];
            const csv = XLSX.utils.sheet_to_csv(worksheet);
            
            setProgress(100);
            setTimeout(() => {
              setIsUploading(false);
              onDataLoaded(csv);
            }, 400);
          } catch (err) {
            setIsUploading(false);
            alert("Error processing Excel file. Please try saving as CSV.");
          }
        };
        reader.readAsArrayBuffer(file);
      } else {
        const reader = new FileReader();
        reader.onprogress = (event) => {
          if (event.lengthComputable) {
            setProgress(Math.round((event.loaded / event.total) * 100));
          }
        };
        reader.onload = (event) => {
          setProgress(100);
          const text = event.target?.result as string;
          setTimeout(() => {
            setIsUploading(false);
            onDataLoaded(text);
          }, 400);
        };
        reader.readAsText(file);
      }
    }
  };

  return (
    <div 
      onClick={() => !isUploading && fileInputRef.current?.click()}
      className={`relative group overflow-hidden cursor-pointer flex flex-col items-center justify-center p-8 border-2 border-dashed rounded-[2rem] transition-all duration-300 
        ${isLoaded 
          ? 'bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-emerald-950/20 dark:border-emerald-800 dark:text-emerald-400' 
          : isUploading
          ? 'bg-indigo-50 border-indigo-300 ring-2 ring-indigo-100 ring-offset-2 dark:bg-indigo-950/20 dark:border-indigo-800'
          : 'bg-white border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/30 shadow-sm dark:bg-slate-900 dark:border-slate-800 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/10'
        }`}
    >
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleFileChange} 
        className="hidden" 
        accept=".csv,.txt,.xls,.xlsx"
      />
      
      <div className={`p-5 rounded-[1.5rem] mb-4 transition-transform group-hover:scale-110 shadow-sm
        ${isLoaded ? 'bg-emerald-100 dark:bg-emerald-900/40' : isUploading ? 'bg-indigo-100 dark:bg-indigo-900/40' : 'bg-slate-100 dark:bg-slate-800'}`}>
        {isLoaded ? (
          <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
        ) : isUploading ? (
          <Loader2 className="w-8 h-8 text-indigo-600 dark:text-indigo-400 animate-spin" />
        ) : (
          icon || <FileSpreadsheet className="w-8 h-8 text-indigo-600 dark:text-indigo-400" />
        )}
      </div>

      <h3 className="font-black uppercase tracking-tight text-sm dark:text-slate-200">{isUploading ? 'Validating...' : label}</h3>
      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mt-2">
        {isUploading ? `${progress}% Processing` : isLoaded ? 'Data active' : 'Support: Excel, CSV, TXT'}
      </p>
      
      {(isUploading || isLoaded) && (
        <div className="absolute bottom-0 left-0 w-full h-1.5 bg-slate-100 dark:bg-slate-800">
          <div 
            className={`h-full transition-all duration-300 ease-out ${isLoaded ? 'bg-emerald-500' : 'bg-indigo-500'}`}
            style={{ width: `${progress || (isLoaded ? 100 : 0)}%` }}
          />
        </div>
      )}

      {isLoaded && (
        <div className="absolute top-6 right-6 animate-pulse">
          <div className="w-2.5 h-2.5 bg-emerald-500 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.6)]"></div>
        </div>
      )}
    </div>
  );
};

export default FileUpload;
