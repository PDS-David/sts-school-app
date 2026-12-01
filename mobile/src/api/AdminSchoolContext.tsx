import React,{createContext,useContext,useState,useEffect,useCallback,useRef}from'react';
import api from'./client';import{useAuth}from'./AuthContext';
export interface School{id:number;code:string;name:string}
interface AdminSchoolState{schools:School[];selectedSchoolCode:string|null;selectedSchool:School|null;loading:boolean;error:string|null;selectSchool:(code:string)=>void;refreshSchools:()=>Promise<void>}
const AdminSchoolContext=createContext<AdminSchoolState>({}as AdminSchoolState);export const useAdminSchool=()=>useContext(AdminSchoolContext);
/** School choice is session-local; a failed refresh must not erase the last usable choices. */
export function AdminSchoolProvider({children}:{children:React.ReactNode}){
 const{user}=useAuth();const[schools,setSchools]=useState<School[]>([]);const[selectedSchoolCode,setSelectedCode]=useState<string|null>(null);const[loading,setLoading]=useState(false);const[error,setError]=useState<string|null>(null);const requestVersion=useRef(0);
 const refreshSchools=useCallback(async()=>{
  const request=++requestVersion.current;
  if(user?.role!=='admin'&&user?.role!=='finance_admin'){setSchools([]);setSelectedCode(null);setError(null);setLoading(false);return;}
  setLoading(true);setError(null);
  try{
   const{data}=await api.get('/academic/schools');
   if(request!==requestVersion.current)return;
   const next=Array.isArray(data.schools)?data.schools:[];
   setSchools(next);
   setSelectedCode(current=>current&&next.some((s:School)=>s.code===current)?current:null);
  }catch(e:any){
   // Keep previously loaded schools and the current selection so a transient
   // network/API failure cannot make the school switcher disappear.
   if(request===requestVersion.current)setError(e?.response?.data?.error??'Could not load the school list. Check your connection and retry.');
  }finally{if(request===requestVersion.current)setLoading(false);}
 },[user?.id,user?.role]);
 useEffect(()=>{
  // Never carry one administrator's school list into another account's session.
  // The request version also prevents an older account's late response from
  // repopulating the new account's switcher.
  setSchools([]);setSelectedCode(null);setError(null);delete (api.defaults.headers.common as any)['x-school-code'];
  void refreshSchools();
 },[user?.id,user?.role,refreshSchools]);
 useEffect(()=>{
  if((user?.role==='admin'||user?.role==='finance_admin')&&selectedSchoolCode){(api.defaults.headers.common as any)['x-school-code']=selectedSchoolCode;}
  else{delete (api.defaults.headers.common as any)['x-school-code'];}
 },[user?.role,selectedSchoolCode]);
 const selectSchool=useCallback((code:string)=>{
  if(schools.some(s=>s.code===code)){(api.defaults.headers.common as any)['x-school-code']=code;setSelectedCode(code);}
 },[schools]);
 const selectedSchool=schools.find(s=>s.code===selectedSchoolCode)??null;
 return <AdminSchoolContext.Provider value={{schools,selectedSchoolCode,selectedSchool,loading,error,selectSchool,refreshSchools}}>{children}</AdminSchoolContext.Provider>;
}
