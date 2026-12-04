const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');

// Load local secrets without a third-party dotenv package. Process env wins.
const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const root = path.join(__dirname, 'public');
const port = Number(process.env.PORT || 3000);
const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml' };
const cache = new Map();

function send(res, status, body, type='application/json; charset=utf-8') {
  res.writeHead(status, {'Content-Type':type, 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'strict-origin-when-cross-origin'});
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}
async function readJson(req, maxBytes=8192) {
  let body='', bytes=0;
  for await (const chunk of req) {
    bytes+=chunk.length;
    if(bytes>maxBytes)throw new Error('Request body is too large');
    body+=chunk;
  }
  return body?JSON.parse(body):{};
}
function tmdbConfigured(){return Boolean(process.env.TMDB_API_KEY || process.env.TMDB_READ_ACCESS_TOKEN)}
function mdblistConfigured(){return Boolean(process.env.MDBLIST_API_KEY)}
async function tmdb(endpoint, params={}) {
  const key=process.env.TMDB_API_KEY;
  const url=new URL('https://api.themoviedb.org/3'+endpoint);
  for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
  if(key)url.searchParams.set('api_key',key);
  const headers={'Accept':'application/json'};
  if(process.env.TMDB_READ_ACCESS_TOKEN)headers.Authorization='Bearer '+process.env.TMDB_READ_ACCESS_TOKEN;
  const response=await fetch(url,{headers,signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw new Error('TMDB responded '+response.status);
  return response.json();
}
async function mdblist(endpoint, params={}) {
  if(!mdblistConfigured()) throw new Error('MDBList is not configured');
  const url=new URL('https://api.mdblist.com/'+endpoint.replace(/^\//,''));
  for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
  url.searchParams.set('apikey',process.env.MDBLIST_API_KEY);
  const response=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw new Error('MDBList responded '+response.status);
  return response.json();
}
function tmdbLanguage(value){return value==='en'?'en-US':'ar-SA'}
async function tmdbMovieDetails(id,language='ar',includeVideos=true) {
  const locale=tmdbLanguage(language),short=language==='en'?'en':'ar';
  const params={language:locale,include_video_language:`${short},en,null`};
  if(includeVideos)params.append_to_response='videos';
  const imageLanguages=[...new Set([short,'en','ar','null'])].join(',');
  const [details,images]=await Promise.all([
    tmdb('/movie/'+id,params),
    tmdb('/movie/'+id+'/images',{language:locale,include_image_language:imageLanguages}).catch(()=>null),
  ]);
  if(includeVideos){
    let videos=details.videos?.results||[];
    if(!videos.length){try{const response=await tmdb('/movie/'+id+'/videos',{language:locale,include_video_language:`${short},en,null`});videos=response.results||[]}catch{}}
    if(!videos.length&&language!=='en'){try{const response=await tmdb('/movie/'+id+'/videos',{language:'en-US',include_video_language:'en,null'});videos=response.results||[]}catch{}}
    details.videos={results:videos.sort((a,b)=>Number(b.iso_639_1===short)-Number(a.iso_639_1===short))};
  }
  try{
    if(images){
    details.images=images;
    const choose=(items)=>{const list=items||[];return list.find(x=>x.iso_639_1===short)||list.find(x=>x.iso_639_1===details.original_language)||list.find(x=>x.iso_639_1===null)||list.sort((a,b)=>(b.vote_average||0)-(a.vote_average||0))[0]};
    details.poster_path=choose(images.posters)?.file_path||details.poster_path;
    details.backdrop_path=choose(images.backdrops)?.file_path||details.backdrop_path;
    }
  }catch{}
  return details;
}
function normalizeTitle(value='') {return String(value).normalize('NFKC').toLocaleLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[^\p{L}\p{N}]/gu,'')}
async function resolveLocalMovie(row,language='ar') {
  const name=String(row.MOVIE_NAME||'').trim(); if(!name)return null;
  const date=row.RELEASE_DATE?new Date(row.RELEASE_DATE):null;
  const validDate=date&&!Number.isNaN(date.valueOf());
  const year=validDate?date.getFullYear():undefined;
  const releaseDate=validDate?`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`:undefined;
  const cacheKey='match:'+normalizeTitle(name)+':'+(year||'')+':'+language;
  const saved=cache.get(cacheKey);if(saved&&saved.expires>Date.now())return saved.data;
  let results=[],exact=[];
  try {
    const params={query:name,include_adult:'false',...(year?{primary_release_year:year}:{})};
    const locales=language==='en'?['en-US','ar-SA']:['ar-SA','en-US'];
    for(const locale of locales){
      const data=await tmdb('/search/movie',{...params,language:locale});results=data.results||[];
      exact=results.filter(m=>normalizeTitle(m.title)===normalizeTitle(name)||normalizeTitle(m.original_title)===normalizeTitle(name));
      if(exact.length)break;
    }
  } catch { return null; }
  const candidates=year?exact.filter(m=>String(m.release_date||'').startsWith(String(year))):exact;
  let match=candidates.length===1?candidates[0]:null;
  if(!match&&releaseDate){const sameDate=candidates.filter(m=>m.release_date===releaseDate);if(sameDate.length===1)match=sameDate[0]}
  cache.set(cacheKey,{data:match,expires:Date.now()+24*60*60*1000});
  return match;
}
async function catalogMovie(row,includeDetails=false,language='ar') {
  const match=await resolveLocalMovie(row,language);
  const local={movieId:row.MOVIE_ID,oracleTitle:row.MOVIE_NAME,title:row.MOVIE_NAME,genre:row.GENRE,duration:row.DURATION,releaseDate:row.RELEASE_DATE,language:row.LANGUAGE,matchStatus:match?'matched':'unmatched'};
  if(!match)return local;
  let details=match;
  const detailMode=includeDetails===true?'full':includeDetails==='summary'?'summary':null;
  if(detailMode){
    const detailsKey='tmdb:movie:'+match.id+':'+language+':'+detailMode;
    const saved=cache.get(detailsKey);
    if(saved&&saved.expires>Date.now())details=saved.data;
    else {try{details=await tmdbMovieDetails(match.id,language,detailMode==='full');cache.set(detailsKey,{data:details,expires:Date.now()+6*60*60*1000})}catch{details=match}}
  }
  return {...local,tmdbId:match.id,title:details.title||match.title,year:(details.release_date||match.release_date||'').slice(0,4),release_date:details.release_date||match.release_date,overview:details.overview||match.overview,poster_path:details.poster_path||match.poster_path,backdrop_path:details.backdrop_path||match.backdrop_path,vote_average:details.vote_average??match.vote_average,runtime:details.runtime||row.DURATION||null,genres:details.genres||[],videos:details.videos?.results||[],credits:details.credits||null,original_title:details.original_title||match.original_title};
}
async function getOracle(){
  if(!process.env.ORACLE_USER||!process.env.ORACLE_PASSWORD||!process.env.ORACLE_CONNECT_STRING)return null;
  let oracledb; try {oracledb=require('oracledb')} catch {return null}
  return {oracledb,connection:await oracledb.getConnection({user:process.env.ORACLE_USER,password:process.env.ORACLE_PASSWORD,connectString:process.env.ORACLE_CONNECT_STRING})};
}
function validDateString(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(value+'T00:00:00Z');
  return !Number.isNaN(date.valueOf())&&date.toISOString().slice(0,10)===value;
}
function addMinutesToDateTime(dateValue,timeValue,minutesToAdd){
  const [year,month,day]=dateValue.split('-').map(Number);
  const [hour,minute]=timeValue.split(':').map(Number);
  const end=new Date(Date.UTC(year,month-1,day,hour,minute+minutesToAdd));
  return `${end.getUTCFullYear()}-${String(end.getUTCMonth()+1).padStart(2,'0')}-${String(end.getUTCDate()).padStart(2,'0')} ${String(end.getUTCHours()).padStart(2,'0')}:${String(end.getUTCMinutes()).padStart(2,'0')}`;
}
async function handler(req,res){
  const url=new URL(req.url,'http://localhost');
  if(req.method==='GET'&&url.pathname==='/api/health'){
    const oracle=Boolean(process.env.ORACLE_USER&&process.env.ORACLE_PASSWORD&&process.env.ORACLE_CONNECT_STRING);
    return send(res,200,{ok:true,tmdbConfigured:tmdbConfigured(),mdblistConfigured:mdblistConfigured(),oracleConfigured:oracle,oracleDriverAvailable:oracle&&(()=>{try{require.resolve('oracledb');return true}catch{return false}})()});
  }
  if(req.method==='POST'&&url.pathname==='/api/auth/login'){
    let body;try{body=await readJson(req)}catch{return send(res,400,{error:'تعذر قراءة بيانات الدخول.'})}
    const type=body.type==='employee'?'employee':body.type==='customer'?'customer':null;
    const phone=String(body.phone||'').trim().replace(/\s/g,'');
    if(!type||!/^05\d{8}$/.test(phone))return send(res,400,{error:'تحقق من نوع الحساب ورقم الجوال.'});
    let db;try{
      db=await getOracle();if(!db)return send(res,503,{error:'تعذر تسجيل الدخول الآن.'});
      if(type==='customer'){
        const result=await db.connection.execute('SELECT Customer_ID, First_Name, Last_Name, Phone FROM Customers WHERE TRIM(Phone)=:phone',{phone},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
        const customer=result.rows?.[0];if(!customer)return send(res,401,{error:'رقم الجوال غير مسجل كمستخدم.'});
        return send(res,200,{user:{type:'customer',customerId:customer.CUSTOMER_ID,firstName:customer.FIRST_NAME,lastName:customer.LAST_NAME,phone:customer.PHONE.trim()}});
      }
      const cinemaId=Number(body.cinemaId);if(!Number.isSafeInteger(cinemaId)||cinemaId<1)return send(res,400,{error:'أدخل رقم سينما صحيحًا.'});
      const result=await db.connection.execute('SELECT e.Employee_ID, e.First_Name, e.Last_Name, e.Phone, e.Cinema_ID, c.Cinema_Name, c.City FROM Employees e JOIN Cinemas c ON c.Cinema_ID=e.Cinema_ID WHERE e.Cinema_ID=:cinemaId AND TRIM(e.Phone)=:phone',{cinemaId,phone},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
      const employee=result.rows?.[0];if(!employee)return send(res,401,{error:'رقم الجوال لا يتبع هذه السينما.'});
      return send(res,200,{user:{type:'employee',employeeId:employee.EMPLOYEE_ID,firstName:employee.FIRST_NAME,lastName:employee.LAST_NAME,phone:employee.PHONE.trim(),cinemaId:employee.CINEMA_ID,cinemaName:employee.CINEMA_NAME,city:employee.CITY}});
    }catch{return send(res,503,{error:'تعذر تسجيل الدخول الآن.'})}finally{if(db)await db.connection.close().catch(()=>{})}
  }
  if(req.method==='GET'&&url.pathname==='/api/movies/trending'){
    if(!tmdbConfigured())return send(res,503,{error:'TMDB is not configured'});
    const language=tmdbLanguage(url.searchParams.get('language'));
    try{const cacheKey='trending:'+language,hit=cache.get(cacheKey);if(hit&&hit.expires>Date.now())return send(res,200,hit.data);const data=await tmdb('/trending/movie/week',{language});cache.set(cacheKey,{data,expires:Date.now()+10*60*1000});return send(res,200,data)}catch(e){return send(res,502,{error:'TMDB request failed',detail:e.message})}
  }
  if(req.method==='GET'&&url.pathname==='/api/movies/search'){
    if(!tmdbConfigured())return send(res,503,{error:'TMDB is not configured'});
    const q=(url.searchParams.get('q')||'').trim();if(!q||q.length>120)return send(res,400,{error:'A search query of 1–120 characters is required'});
    try{return send(res,200,await tmdb('/search/movie',{query:q,language:tmdbLanguage(url.searchParams.get('language')),include_adult:'false'}))}catch(e){return send(res,502,{error:'TMDB request failed',detail:e.message})}
  }
  const movie=url.pathname.match(/^\/api\/movies\/(\d+)$/);
  if(req.method==='GET'&&movie){if(!tmdbConfigured())return send(res,503,{error:'TMDB is not configured'});try{return send(res,200,await tmdbMovieDetails(movie[1],url.searchParams.get('language')))}catch(e){return send(res,502,{error:'TMDB request failed',detail:e.message})}}
  if(req.method==='GET'&&url.pathname==='/api/catalog/posters'){
    const language=url.searchParams.get('language')==='en'?'en':'ar';
    const cacheKey='catalog-metadata-v2:'+language,hit=cache.get(cacheKey);
    if(hit&&hit.expires>Date.now())return send(res,200,hit.data);
    let db;try{
      db=await getOracle();if(!db)return send(res,503,{error:'Oracle is not configured'});
      const result=await db.connection.execute('SELECT Movie_ID, Movie_Name, Genre, Duration, Release_Date, Language FROM Movies ORDER BY Release_Date DESC NULLS LAST, Movie_ID',[],{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
      const rows=result.rows||[],items=new Array(rows.length);let cursor=0;
      const workers=Array.from({length:Math.min(4,rows.length)},async()=>{while(cursor<rows.length){const index=cursor++,row=rows[index];items[index]=tmdbConfigured()?await catalogMovie(row,'summary',language):{movieId:row.MOVIE_ID,title:row.MOVIE_NAME,oracleTitle:row.MOVIE_NAME,matchStatus:'unmatched'};}});
      await Promise.all(workers);
      const data={items:items.map(({movieId,title,oracleTitle,poster_path,backdrop_path,tmdbId,matchStatus,year,release_date,overview,vote_average,runtime,genres,original_title})=>({movieId,title,oracleTitle,poster_path,backdrop_path,tmdbId,matchStatus,year,release_date,overview,vote_average,runtime,genres,original_title})),language};
      cache.set(cacheKey,{data,expires:Date.now()+6*60*60*1000});
      return send(res,200,data);
    }catch(e){return send(res,503,{error:'Movie poster lookup unavailable',detail:e.message})}finally{if(db)await db.connection.close().catch(()=>{})}
  }
  if(req.method==='GET'&&url.pathname==='/api/catalog/movies'){
    let db;try{
      db=await getOracle();if(!db)return send(res,503,{error:'Oracle is not configured'});
      const result=await db.connection.execute('SELECT Movie_ID, Movie_Name, Genre, Duration, Release_Date, Language FROM Movies ORDER BY Release_Date DESC NULLS LAST, Movie_ID',[],{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
      const items=(result.rows||[]).map(row=>({movieId:row.MOVIE_ID,title:row.MOVIE_NAME,oracleTitle:row.MOVIE_NAME,genre:row.GENRE,duration:row.DURATION,releaseDate:row.RELEASE_DATE,language:row.LANGUAGE,matchStatus:'local'}));
      return send(res,200,{items,source:'Oracle'});
    }catch(e){return send(res,503,{error:'Oracle catalog unavailable',detail:e.message})}finally{if(db)await db.connection.close().catch(()=>{})}
  }
  const localMovie=url.pathname.match(/^\/api\/catalog\/movies\/(\d+)$/);
  if(req.method==='GET'&&localMovie){let db;try{db=await getOracle();if(!db)return send(res,503,{error:'Oracle is not configured'});const language=url.searchParams.get('language')==='en'?'en':'ar';const result=await db.connection.execute('SELECT Movie_ID, Movie_Name, Genre, Duration, Release_Date, Language FROM Movies WHERE Movie_ID=:id',{id:Number(localMovie[1])},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});const row=result.rows?.[0];if(!row)return send(res,404,{error:'Local movie was not found'});const match=await resolveLocalMovie(row,language);const ratingsPromise=match&&mdblistConfigured()?(async()=>{try{const key='mdblist:'+match.id,hit=cache.get(key);const data=hit&&hit.expires>Date.now()?hit.data:await mdblist('tmdb/movie/'+match.id+'/');cache.set(key,{data,expires:Date.now()+60*60*1000});return data}catch{return null}})():Promise.resolve(null);const [item,ratings]=await Promise.all([catalogMovie(row,true,language),ratingsPromise]);if(item.tmdbId)item.externalRatings=ratings;return send(res,200,item)}catch(e){return send(res,503,{error:'Movie details unavailable',detail:e.message})}finally{if(db)await db.connection.close().catch(()=>{})}}
  const mdblistMovie=url.pathname.match(/^\/api\/mdblist\/ratings\/(\d+)$/);
  if(req.method==='GET'&&mdblistMovie){const id=mdblistMovie[1],key='mdblist:'+id,hit=cache.get(key);if(hit&&hit.expires>Date.now())return send(res,200,hit.data);try{const data=await mdblist('tmdb/movie/'+id+'/');cache.set(key,{data,expires:Date.now()+60*60*1000});return send(res,200,data)}catch(e){return send(res,mdblistConfigured()?502:503,{error:mdblistConfigured()?'MDBList request failed':'MDBList is not configured',detail:e.message})}}
  if(req.method==='GET'&&url.pathname==='/api/cinemas'){
    let db;try{db=await getOracle();if(!db)return send(res,503,{error:'تعذر تحميل السينمات الآن.'});const result=await db.connection.execute('SELECT c.Cinema_ID, c.Cinema_Name, c.City, c.Location, COUNT(h.Hall_ID) AS Hall_Count FROM Cinemas c LEFT JOIN Cinema_Halls h ON h.Cinema_ID=c.Cinema_ID GROUP BY c.Cinema_ID, c.Cinema_Name, c.City, c.Location ORDER BY c.Cinema_ID',[],{outFormat:db.oracledb.OUT_FORMAT_OBJECT});return send(res,200,{items:result.rows})}catch{return send(res,503,{error:'تعذر تحميل السينمات الآن.'})}finally{if(db)await db.connection.close().catch(()=>{})}
  }
  if(req.method==='GET'&&url.pathname==='/api/bookings'){
    const customerId=Number(url.searchParams.get('customerId')),phone=String(url.searchParams.get('phone')||'').trim();
    if(!Number.isSafeInteger(customerId)||customerId<1||!/^05\d{8}$/.test(phone))return send(res,400,{error:'تعذر تحميل الحجوزات.'});
    let db;try{db=await getOracle();if(!db)return send(res,503,{error:'تعذر تحميل الحجوزات الآن.'});const sql=`SELECT b.Booking_ID, b.Ticket_Number, b.Booking_Date, b.Booking_Status, b.Ticket_Price, s.Start_Time, m.Movie_Name, h.Hall_Name, hs.Row_Label, hs.Seat_Number, c.Cinema_Name FROM Bookings b JOIN Customers cu ON cu.Customer_ID=b.Customer_ID JOIN Showtimes s ON s.Showtime_ID=b.Showtime_ID JOIN Movies m ON m.Movie_ID=s.Movie_ID JOIN Cinema_Halls h ON h.Hall_ID=b.Hall_ID JOIN Hall_Seats hs ON hs.Seat_ID=b.Hall_Seat_ID AND hs.Hall_ID=b.Hall_ID JOIN Cinemas c ON c.Cinema_ID=h.Cinema_ID WHERE b.Customer_ID=:customerId AND TRIM(cu.Phone)=:phone AND UPPER(b.Booking_Status)='CONFIRMED' ORDER BY s.Start_Time DESC`;const result=await db.connection.execute(sql,{customerId,phone},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});return send(res,200,{items:result.rows})}catch{return send(res,503,{error:'تعذر تحميل الحجوزات الآن.'})}finally{if(db)await db.connection.close().catch(()=>{})}
  }
  if(req.method==='GET'&&url.pathname==='/api/employee/options'){
    const employeeId=Number(url.searchParams.get('employeeId')),cinemaId=Number(url.searchParams.get('cinemaId'));
    if(!Number.isSafeInteger(employeeId)||employeeId<1||!Number.isSafeInteger(cinemaId)||cinemaId<1)return send(res,400,{error:'بيانات حساب الموظف غير مكتملة.'});
    let db;try{
      db=await getOracle();if(!db)return send(res,503,{error:'قاعدة البيانات غير متاحة الآن.'});
      const employee=await db.connection.execute('SELECT Employee_ID FROM Employees WHERE Employee_ID=:employeeId AND Cinema_ID=:cinemaId',{employeeId,cinemaId},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
      if(!employee.rows?.length)return send(res,403,{error:'حساب الموظف لا يتبع هذه السينما.'});
      const halls=await db.connection.execute('SELECT Hall_ID, Hall_Name, Hall_Type FROM Cinema_Halls WHERE Cinema_ID=:cinemaId ORDER BY Hall_ID',{cinemaId},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
      const movies=await db.connection.execute('SELECT Movie_ID, Movie_Name, Genre, Duration, Release_Date, Language FROM Movies ORDER BY Movie_Name',{},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
      return send(res,200,{halls:halls.rows||[],movies:movies.rows||[]});
    }catch{return send(res,503,{error:'تعذر تحميل خيارات إضافة الفيلم.'})}finally{if(db)await db.connection.close().catch(()=>{})}
  }
  if(req.method==='POST'&&url.pathname==='/api/employee/showtimes'){
    let body;try{body=await readJson(req)}catch{return send(res,400,{error:'تعذر قراءة بيانات العرض.'})}
    const employeeId=Number(body.employeeId),cinemaId=Number(body.cinemaId),hallId=Number(body.hallId);
    const startDate=String(body.startDate||body.showDate||''),endDate=String(body.endDate||body.showDate||''),startTime=String(body.startTime||''),price=Number(body.ticketPrice);
    const existingMovieId=body.movieId==null||body.movieId===''?null:Number(body.movieId);
    const newMovie=body.newMovie&&typeof body.newMovie==='object'?body.newMovie:null;
    const employeePhone=String(body.phone||'').trim();
    if(!Number.isSafeInteger(employeeId)||employeeId<1||!Number.isSafeInteger(cinemaId)||cinemaId<1||!Number.isSafeInteger(hallId)||hallId<1)return send(res,400,{error:'اختر قاعة صحيحة.'});
    if(!/^05\d{8}$/.test(employeePhone))return send(res,400,{error:'أعد تسجيل الدخول بحساب الموظف.'});
    if((existingMovieId==null&&!newMovie)||(existingMovieId!=null&&(!Number.isSafeInteger(existingMovieId)||existingMovieId<1)))return send(res,400,{error:'اختر فيلمًا أو أدخل بيانات فيلم جديد.'});
    if(!validDateString(startDate)||!validDateString(endDate)||startDate>endDate||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(startTime))return send(res,400,{error:'أدخل تاريخ بداية ونهاية ووقتًا صحيحًا.'});
    const dayCount=Math.floor((Date.parse(endDate+'T00:00:00Z')-Date.parse(startDate+'T00:00:00Z'))/86400000)+1;
    if(dayCount>366)return send(res,400,{error:'مدة جدولة العرض لا تتجاوز سنة واحدة.'});
    const showDates=Array.from({length:dayCount},(_,index)=>{const date=new Date(Date.parse(startDate+'T00:00:00Z')+index*86400000);return date.toISOString().slice(0,10)});
    const [startHour,startMinute]=startTime.split(':').map(Number),minuteOfDay=startHour*60+startMinute;
    if(startMinute%15!==0||!(minuteOfDay>=600||minuteOfDay<=120))return send(res,400,{error:'مواعيد العرض تكون كل 15 دقيقة بين 10 صباحًا و2 صباحًا.'});
    if(!Number.isFinite(price)||price<=0||price>9999.99)return send(res,400,{error:'أدخل سعرًا صحيحًا للتذكرة.'});
    if(newMovie){
      newMovie.name=String(newMovie.name||'').trim();newMovie.genre=String(newMovie.genre||'').trim();newMovie.language=String(newMovie.language||'en').trim();
      newMovie.duration=Number(newMovie.duration||120);
      newMovie.releaseDate=newMovie.releaseDate?String(newMovie.releaseDate):null;
      if(!newMovie.name||newMovie.name.length>100||newMovie.genre.length>30||newMovie.language.length>20||!Number.isSafeInteger(newMovie.duration)||newMovie.duration<30||newMovie.duration>360)return send(res,400,{error:'تحقق من اسم الفيلم ونوعه ومدته.'});
      if(newMovie.releaseDate&&!validDateString(newMovie.releaseDate))return send(res,400,{error:'تاريخ إصدار الفيلم غير صحيح.'});
      if(newMovie.releaseDate&&newMovie.releaseDate>startDate)return send(res,400,{error:'تاريخ بداية العرض يسبق تاريخ إصدار الفيلم.'});
    }
    let db;try{
      db=await getOracle();if(!db)return send(res,503,{error:'قاعدة البيانات غير متاحة الآن.'});
      const employee=await db.connection.execute('SELECT Employee_ID FROM Employees WHERE Employee_ID=:employeeId AND Cinema_ID=:cinemaId AND TRIM(Phone)=:phone',{employeeId,cinemaId,phone:employeePhone},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
      if(!employee.rows?.length)return send(res,403,{error:'حساب الموظف لا يتبع هذه السينما.'});
      const hallResult=await db.connection.execute('SELECT Hall_ID, Hall_Name, Hall_Type FROM Cinema_Halls WHERE Hall_ID=:hallId AND Cinema_ID=:cinemaId',{hallId,cinemaId},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
      const hall=hallResult.rows?.[0];if(!hall)return send(res,400,{error:'القاعة المحددة لا تتبع سينما الموظف.'});
      let movie;
      if(existingMovieId!=null){
        const result=await db.connection.execute('SELECT Movie_ID, Movie_Name, Duration FROM Movies WHERE Movie_ID=:id',{id:existingMovieId},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
        movie=result.rows?.[0];if(!movie)return send(res,404,{error:'الفيلم المحدد غير موجود.'});
      }else{
        await db.connection.execute('LOCK TABLE Movies IN EXCLUSIVE MODE');
        const duplicate=await db.connection.execute('SELECT Movie_ID, Movie_Name, Duration FROM Movies WHERE UPPER(TRIM(Movie_Name))=UPPER(TRIM(:name))',{name:newMovie.name},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
        movie=duplicate.rows?.[0];
        if(!movie){
          const next=await db.connection.execute('SELECT NVL(MAX(Movie_ID),0)+1 AS NEXT_ID FROM Movies',[],{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
          const movieId=Number(next.rows?.[0]?.NEXT_ID);
          if(!Number.isSafeInteger(movieId)||movieId>999999)throw new Error('MOVIE_ID_CAPACITY');
          await db.connection.execute(`INSERT INTO Movies (Movie_ID, Movie_Name, Genre, Duration, Release_Date, Language) VALUES (:id, :name, :genre, :duration, CASE WHEN :releaseDate IS NULL THEN NULL ELSE TO_DATE(:releaseDate,'YYYY-MM-DD') END, :language)`,{id:movieId,name:newMovie.name,genre:newMovie.genre||null,duration:newMovie.duration,releaseDate:newMovie.releaseDate,language:newMovie.language||'en'});
          movie={MOVIE_ID:movieId,MOVIE_NAME:newMovie.name,DURATION:newMovie.duration};
        }
      }
      const duration=Number(movie.DURATION||newMovie?.duration||0);
      if(!Number.isSafeInteger(duration)||duration<1)throw new Error('MOVIE_DURATION_MISSING');
      const businessStart=minuteOfDay<=120?minuteOfDay+1440:minuteOfDay;
      if(businessStart+duration>1560){await db.connection.rollback();return send(res,400,{error:'ينبغي أن ينتهي العرض قبل الساعة 2 صباحًا.'})}
      const pastStart=await db.connection.execute("SELECT COUNT(*) AS PAST_COUNT FROM DUAL WHERE TO_DATE(:startDate||' '||:startTime,'YYYY-MM-DD HH24:MI')<=SYSDATE",{startDate,startTime},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
      if(Number(pastStart.rows?.[0]?.PAST_COUNT)>0){await db.connection.rollback();return send(res,400,{error:'تاريخ ووقت بداية العرض يجب أن يكونا في المستقبل.'})}
      await db.connection.execute('LOCK TABLE Showtimes IN EXCLUSIVE MODE');
      for(const showDate of showDates){
        const startDateTime=showDate+' '+startTime;
        const endDateTime=addMinutesToDateTime(showDate,startTime,duration);
        const overlap=await db.connection.execute(`SELECT COUNT(*) AS CONFLICTS FROM Showtimes WHERE Hall_ID=:hallId AND Start_Time<TO_DATE(:endDateTime,'YYYY-MM-DD HH24:MI') AND End_Time>TO_DATE(:startDateTime,'YYYY-MM-DD HH24:MI')`,{hallId,endDateTime,startDateTime},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
        if(Number(overlap.rows?.[0]?.CONFLICTS)>0){await db.connection.rollback();return send(res,409,{error:'يوجد تعارض في القاعة بتاريخ '+showDate+'.'})}
      }
      const nextShowtime=await db.connection.execute('SELECT NVL(MAX(Showtime_ID),0)+1 AS NEXT_ID FROM Showtimes',[],{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
      const firstShowtimeId=Number(nextShowtime.rows?.[0]?.NEXT_ID);
      if(!Number.isSafeInteger(firstShowtimeId)||firstShowtimeId+showDates.length-1>999999)throw new Error('SHOWTIME_ID_CAPACITY');
      for(let index=0;index<showDates.length;index++){
        const showDate=showDates[index],showtimeId=firstShowtimeId+index;
        const startDateTime=showDate+' '+startTime,endDateTime=addMinutesToDateTime(showDate,startTime,duration);
        await db.connection.execute(`INSERT INTO Showtimes (Showtime_ID, Movie_ID, Hall_ID, Show_Date, Start_Time, End_Time, Ticket_Price) VALUES (:showtimeId,:movieId,:hallId,TO_DATE(:showDate,'YYYY-MM-DD'),TO_DATE(:startDateTime,'YYYY-MM-DD HH24:MI'),TO_DATE(:endDateTime,'YYYY-MM-DD HH24:MI'),:price)`,{showtimeId,movieId:movie.MOVIE_ID,hallId,showDate,startDateTime,endDateTime,price});
      }
      await db.connection.commit();
      return send(res,201,{showtime:{showtimeId:firstShowtimeId,movieId:movie.MOVIE_ID,movieName:movie.MOVIE_NAME,hallId,hallName:hall.HALL_NAME,hallType:hall.HALL_TYPE,startDate,endDate,startTime,count:showDates.length,ticketPrice:price}});
    }catch(e){
      if(db)await db.connection.rollback().catch(()=>{});
      if(e.errorNum===1)return send(res,409,{error:'يتعارض هذا العرض مع بيانات موجودة.'});
      if(e.message==='MOVIE_DURATION_MISSING')return send(res,400,{error:'أدخل مدة الفيلم حتى نحدد نهاية العرض.'});
      if(e.message==='MOVIE_ID_CAPACITY'||e.message==='SHOWTIME_ID_CAPACITY')return send(res,409,{error:'وصلت قاعدة البيانات إلى الحد الأقصى لمعرّفات السجلات.'});
      return send(res,503,{error:'تعذر حفظ الفيلم والعرض الآن.'});
    }finally{if(db)await db.connection.close().catch(()=>{})}
  }
  if(req.method==='GET'&&url.pathname==='/api/employee/dashboard'){
    const employeeId=Number(url.searchParams.get('employeeId')),cinemaId=Number(url.searchParams.get('cinemaId'));if(!Number.isSafeInteger(employeeId)||!Number.isSafeInteger(cinemaId))return send(res,400,{error:'تعذر تحميل لوحة الموظف.'});
    let db;try{db=await getOracle();if(!db)return send(res,503,{error:'تعذر تحميل لوحة الموظف الآن.'});const employee=await db.connection.execute('SELECT e.Employee_ID, e.First_Name, e.Last_Name, e.Cinema_ID, c.Cinema_Name, c.City FROM Employees e JOIN Cinemas c ON c.Cinema_ID=e.Cinema_ID WHERE e.Employee_ID=:employeeId AND e.Cinema_ID=:cinemaId',{employeeId,cinemaId},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});if(!employee.rows?.length)return send(res,403,{error:'الحساب لا يتبع هذه السينما.'});const stats=await db.connection.execute(`SELECT (SELECT COUNT(*) FROM Cinema_Halls WHERE Cinema_ID=:id) AS Hall_Count,(SELECT COUNT(*) FROM Employees WHERE Cinema_ID=:id) AS Employee_Count,(SELECT COUNT(DISTINCT s.Movie_ID) FROM Showtimes s JOIN Cinema_Halls h ON h.Hall_ID=s.Hall_ID WHERE h.Cinema_ID=:id AND s.Start_Time>SYSDATE) AS Movie_Count,(SELECT COUNT(*) FROM Showtimes s JOIN Cinema_Halls h ON h.Hall_ID=s.Hall_ID WHERE h.Cinema_ID=:id AND s.Start_Time>SYSDATE) AS Showtime_Count,(SELECT COUNT(*) FROM Bookings b JOIN Showtimes s ON s.Showtime_ID=b.Showtime_ID JOIN Cinema_Halls h ON h.Hall_ID=s.Hall_ID WHERE h.Cinema_ID=:id AND UPPER(b.Booking_Status)='CONFIRMED') AS Booking_Count FROM DUAL`,{id:cinemaId},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});const moviesResult=await db.connection.execute(`SELECT m.Movie_ID, m.Movie_Name, COUNT(*) AS Showtime_Count, MIN(s.Show_Date) AS Start_Date, MAX(s.Show_Date) AS End_Date FROM Movies m JOIN Showtimes s ON s.Movie_ID=m.Movie_ID JOIN Cinema_Halls h ON h.Hall_ID=s.Hall_ID WHERE h.Cinema_ID=:id AND s.Start_Time>SYSDATE GROUP BY m.Movie_ID,m.Movie_Name ORDER BY Showtime_Count DESC,m.Movie_Name FETCH FIRST 8 ROWS ONLY`,{id:cinemaId},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});return send(res,200,{employee:employee.rows[0],stats:stats.rows[0],movies:moviesResult.rows})}catch{return send(res,503,{error:'تعذر تحميل لوحة الموظف الآن.'})}finally{if(db)await db.connection.close().catch(()=>{})}
  }
  if(req.method==='GET'&&url.pathname==='/api/showtimes'){
    if(!url.searchParams.get('movieId'))return send(res,400,{error:'movieId is required'});
    let db;try{db=await getOracle();if(!db)return send(res,503,{error:'Oracle is not configured'});const mid=Number(url.searchParams.get('movieId'));if(!Number.isSafeInteger(mid))return send(res,400,{error:'movieId must be a local Movie_ID'});const sql=`SELECT m.Movie_ID, m.Movie_Name, c.Cinema_ID, c.Cinema_Name, c.City, c.Location, h.Hall_ID, h.Hall_Name, h.Hall_Type, s.Showtime_ID, s.Show_Date, s.Start_Time, s.End_Time, s.Ticket_Price FROM Movies m JOIN Showtimes s ON s.Movie_ID=m.Movie_ID JOIN Cinema_Halls h ON h.Hall_ID=s.Hall_ID JOIN Cinemas c ON c.Cinema_ID=h.Cinema_ID WHERE m.Movie_ID=:id AND s.Start_Time>SYSDATE ORDER BY s.Show_Date, s.Start_Time`;const result=await db.connection.execute(sql,{id:mid},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});return send(res,200,{items:result.rows,priceAvailable:true})}catch(e){return send(res,503,{error:'Oracle showtime query unavailable',detail:e.message})}finally{if(db)await db.connection.close().catch(()=>{})}
  }
  const showtimeSeats=url.pathname.match(/^\/api\/showtimes\/(\d+)\/seats$/);
  if(req.method==='GET'&&showtimeSeats){let db;try{db=await getOracle();if(!db)return send(res,503,{error:'Oracle is not configured'});const sql=`SELECT s.Showtime_ID, s.Ticket_Price, h.Hall_Name, hs.Row_Label, hs.Seat_Position, hs.Seat_Type, CASE WHEN b.Booking_ID IS NULL THEN hs.Seat_ID END AS Seat_ID, CASE WHEN b.Booking_ID IS NULL THEN hs.Seat_Number END AS Seat_Number, CASE WHEN b.Booking_ID IS NULL THEN 'Y' ELSE 'N' END AS Available FROM Showtimes s JOIN Cinema_Halls h ON h.Hall_ID=s.Hall_ID JOIN Hall_Seats hs ON hs.Hall_ID=h.Hall_ID LEFT JOIN Bookings b ON b.Showtime_ID=s.Showtime_ID AND b.Hall_Seat_ID=hs.Seat_ID AND UPPER(b.Booking_Status) NOT IN ('CANCELLED','CANCELED') WHERE s.Showtime_ID=:id AND s.Start_Time>SYSDATE AND hs.Is_Active='Y' ORDER BY hs.Row_Label, hs.Seat_Position`;const result=await db.connection.execute(sql,{id:Number(showtimeSeats[1])},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});return send(res,200,{items:result.rows})}catch(e){return send(res,503,{error:'Seat map query unavailable',detail:e.message})}finally{if(db)await db.connection.close().catch(()=>{})}}
  if(req.method==='POST'&&url.pathname==='/api/bookings'){
    let body;try{body=await readJson(req)}catch{return send(res,400,{error:'تعذر قراءة بيانات الحجز.'})}
    const customerId=Number(body.customerId),showtimeId=Number(body.showtimeId),seatId=Number(body.seatId),phone=String(body.phone||'').trim();
    if(!Number.isSafeInteger(customerId)||customerId<1||!Number.isSafeInteger(showtimeId)||showtimeId<1||!Number.isSafeInteger(seatId)||seatId<1||!/^05\d{8}$/.test(phone))return send(res,400,{error:'بيانات الحجز غير مكتملة.'});
    let db;try{
      db=await getOracle();if(!db)return send(res,503,{error:'قاعدة البيانات غير متاحة الآن.'});
      const customer=await db.connection.execute('SELECT Customer_ID FROM Customers WHERE Customer_ID=:customerId AND TRIM(Phone)=:phone',{customerId,phone},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
      if(!customer.rows?.length)return send(res,403,{error:'سجّل الدخول بحساب العميل أولًا.'});
      await db.connection.execute('LOCK TABLE Bookings IN EXCLUSIVE MODE');
      const session=await db.connection.execute(`SELECT s.Showtime_ID, s.Hall_ID, s.Ticket_Price, m.Movie_Name, h.Hall_Name, c.Cinema_Name, hs.Row_Label, hs.Seat_Number FROM Showtimes s JOIN Movies m ON m.Movie_ID=s.Movie_ID JOIN Cinema_Halls h ON h.Hall_ID=s.Hall_ID JOIN Cinemas c ON c.Cinema_ID=h.Cinema_ID JOIN Hall_Seats hs ON hs.Hall_ID=s.Hall_ID AND hs.Seat_ID=:seatId AND hs.Is_Active='Y' WHERE s.Showtime_ID=:showtimeId AND s.Show_Date>=TRUNC(SYSDATE) AND s.Start_Time>SYSDATE`,{showtimeId,seatId},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
      const show=session.rows?.[0];if(!show){await db.connection.rollback();return send(res,409,{error:'العرض أو المقعد لم يعد متاحًا.'})}
      const occupied=await db.connection.execute(`SELECT Booking_ID FROM Bookings WHERE Showtime_ID=:showtimeId AND Hall_Seat_ID=:seatId AND UPPER(Booking_Status) NOT IN ('CANCELLED','CANCELED')`,{showtimeId,seatId},{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
      if(occupied.rows?.length){await db.connection.rollback();return send(res,409,{error:'هذا المقعد محجوز بالفعل، اختر مقعدًا آخر.'})}
      const next=await db.connection.execute('SELECT NVL(MAX(Booking_ID),0)+1 AS NEXT_ID FROM Bookings',[],{outFormat:db.oracledb.OUT_FORMAT_OBJECT});
      const bookingId=Number(next.rows?.[0]?.NEXT_ID);if(!Number.isSafeInteger(bookingId)||bookingId>999999)throw new Error('BOOKING_ID_CAPACITY');
      await db.connection.execute(`INSERT INTO Bookings (Booking_ID,Ticket_Number,Customer_ID,Showtime_ID,Booking_Date,Ticket_Price,Booking_Status,Hall_ID,Hall_Seat_ID) VALUES (:bookingId,:ticketNumber,:customerId,:showtimeId,SYSDATE,:ticketPrice,'CONFIRMED',:hallId,:seatId)`,{bookingId,ticketNumber:bookingId,customerId,showtimeId,ticketPrice:show.TICKET_PRICE,hallId:show.HALL_ID,seatId});
      await db.connection.commit();
      return send(res,201,{booking:{bookingId,ticketNumber:bookingId,movieName:show.MOVIE_NAME,cinemaName:show.CINEMA_NAME,hallName:show.HALL_NAME,rowLabel:show.ROW_LABEL,seatNumber:show.SEAT_NUMBER,startTime:show.START_TIME,ticketPrice:show.TICKET_PRICE}});
    }catch(e){
      if(db)await db.connection.rollback().catch(()=>{});
      if(e.errorNum===1)return send(res,409,{error:'هذا المقعد حُجز للتو. حدّث المقاعد واختر مقعدًا آخر.'});
      if(e.message==='BOOKING_ID_CAPACITY')return send(res,409,{error:'وصلت قاعدة البيانات إلى الحد الأقصى لمعرّفات الحجوزات.'});
      return send(res,503,{error:'تعذر إتمام الحجز الآن.'});
    }finally{if(db)await db.connection.close().catch(()=>{})}
  }
  const cancelBooking=url.pathname.match(/^\/api\/bookings\/(\d+)\/cancel$/);
  if(req.method==='POST'&&cancelBooking){
    let body;try{body=await readJson(req)}catch{return send(res,400,{error:'تعذر قراءة طلب الإلغاء.'})}
    const bookingId=Number(cancelBooking[1]),customerId=Number(body.customerId),phone=String(body.phone||'').trim();
    if(!Number.isSafeInteger(bookingId)||bookingId<1||!Number.isSafeInteger(customerId)||customerId<1||!/^05\d{8}$/.test(phone))return send(res,400,{error:'بيانات إلغاء الحجز غير مكتملة.'});
    let db;try{
      db=await getOracle();if(!db)return send(res,503,{error:'قاعدة البيانات غير متاحة الآن.'});
      const result=await db.connection.execute(`UPDATE Bookings b SET Booking_Status='CANCELLED' WHERE b.Booking_ID=:bookingId AND b.Customer_ID=:customerId AND UPPER(b.Booking_Status)='CONFIRMED' AND EXISTS (SELECT 1 FROM Customers cu WHERE cu.Customer_ID=b.Customer_ID AND TRIM(cu.Phone)=:phone) AND EXISTS (SELECT 1 FROM Showtimes s WHERE s.Showtime_ID=b.Showtime_ID AND s.Start_Time>SYSDATE)`,{bookingId,customerId,phone},{autoCommit:true});
      if(result.rowsAffected!==1)return send(res,409,{error:'تعذر الإلغاء: ربما بدأ العرض أو أُلغي الحجز مسبقًا.'});
      return send(res,200,{cancelled:true,bookingId});
    }catch{return send(res,503,{error:'تعذر إلغاء الحجز الآن.'})}finally{if(db)await db.connection.close().catch(()=>{})}
  }
  if(url.pathname.startsWith('/api/'))return send(res,404,{error:'API route not found'});
  const requested=decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname);
  const file=path.resolve(root,'.'+requested);
  if(file!==root&&!file.startsWith(root+path.sep))return send(res,403,{error:'Forbidden'});
  fs.readFile(file,(err,data)=>{if(err)return send(res,404,'Not found','text/plain; charset=utf-8');send(res,200,data,mime[path.extname(file)]||'application/octet-stream')});
}
http.createServer((req,res)=>{handler(req,res).catch(e=>send(res,500,{error:'Internal server error',detail:e.message}))}).listen(port,()=>console.log(`Cinema Management Database listening at http://localhost:${port}`));
