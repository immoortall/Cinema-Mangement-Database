import 'dotenv/config';
import oracledb from 'oracledb';

const REQUIRED_ENV = ['ORACLE_USER', 'ORACLE_PASSWORD', 'ORACLE_CONNECT_STRING'];
for (const name of REQUIRED_ENV) {
  if (!process.env[name]) throw new Error(`Missing ${name} in .env`);
}

const movies = [
  { name: 'The Odyssey', tmdbId: 1368337, releaseDate: '2026-07-15', duration: 173, genre: 'Adventure', language: 'en' },
  { name: 'Prime Time', tmdbId: 745078, releaseDate: '2021-01-30', duration: 93, genre: 'Drama', language: 'pl' },
  { name: 'Resident Evil', tmdbId: 1423191, releaseDate: '2026-09-16', duration: 94, genre: 'Horror', language: 'en' },
  { name: 'F1', tmdbId: 911430, releaseDate: '2025-06-25', duration: 156, genre: 'Action', language: 'en' },
  { name: 'Pulp Fiction', tmdbId: 680, releaseDate: '1994-09-10', duration: 154, genre: 'Thriller', language: 'en' },
  { name: 'Spider-Man: Brand New Day', tmdbId: 969681, releaseDate: '2026-07-29', duration: 145, genre: 'Science Fiction', language: 'en' },
  { name: 'Toy Story 5', tmdbId: 1084244, releaseDate: '2026-06-17', duration: 102, genre: 'Animation', language: 'en' },
  { name: 'Michael', tmdbId: 936075, releaseDate: '2026-04-22', duration: 128, genre: 'Music', language: 'en' },
  { name: 'Interstellar', tmdbId: 157336, releaseDate: '2014-11-04', duration: 169, genre: 'Adventure', language: 'en' },
  { name: 'Back to the Future', tmdbId: 105, releaseDate: '1985-07-03', duration: 116, genre: 'Adventure', language: 'en' },
  { name: 'GoodFellas', tmdbId: 769, releaseDate: '1990-09-12', duration: 145, genre: 'Drama', language: 'en' },
  { name: 'Heart of the Beast', tmdbId: 1263337, releaseDate: '2026-09-19', duration: 101, genre: 'Adventure', language: 'en' },
  { name: 'Dune: Part Three', tmdbId: 1170608, releaseDate: '2026-12-15', duration: 150, genre: 'Science Fiction', language: 'en' },
  { name: 'Avengers: Endgame', tmdbId: 299534, releaseDate: '2019-04-24', duration: 181, genre: 'Adventure', language: 'en' },
  { name: 'Avengers: Doomsday', tmdbId: 1003596, releaseDate: '2026-12-16', duration: 165, genre: 'Science Fiction', language: 'en' },
  { name: '12 Angry Men', tmdbId: 389, releaseDate: '1957-04-10', duration: 97, genre: 'Drama', language: 'en' },
  { name: 'My Neighbor Totoro', tmdbId: 8392, releaseDate: '1988-04-16', duration: 86, genre: 'Fantasy', language: 'ja' },
  { name: 'Ebenezer', tmdbId: 1567605, releaseDate: '2026-11-11', duration: 115, genre: 'Fantasy', language: 'en' },
  { name: 'Godzilla Minus Zero', tmdbId: 1381071, releaseDate: '2026-11-03', duration: 135, genre: 'Science Fiction', language: 'ja' },
  { name: 'Ford v Ferrari', tmdbId: 359724, releaseDate: '2019-11-13', duration: 153, genre: 'Drama', language: 'en' },
].map((movie, index) => ({ id: index + 1, ...movie }));

const cinemaSpecs = [
  ['Empire Cinema - الراشد مول', 'الراشد مول'],
  ['Movi Cinema - الكورنيش', 'الكورنيش'],
  ['Cinemapolis - الحكير', 'الحكير'],
  ['AMC Cinema - السويس', 'السويس'],
  ['Vox Cinema - مخطط 6', 'مخطط 6'],
];

const firstNames = ['خالد', 'فهد', 'نورة', 'سارة', 'محمد', 'عبدالله', 'جود', 'هدى', 'فيصل', 'ريم', 'تركي', 'لينا', 'ياسر', 'مريم', 'علي', 'شذى', 'أحمد', 'دانا', 'عمر', 'لطيفة'];
const familyNames = ['القحطاني', 'الغامدي', 'الزهراني', 'الشهري', 'المالكي', 'العسيري', 'الحربي', 'الحكمي', 'العمري', 'الفيفي'];
const jobs = ['مدير سينما', 'موظف تذاكر', 'موظف تذاكر', 'مشرف صالة', 'مشرف صالة', 'مشغل عرض', 'مشغل عرض', 'خدمة عملاء', 'أمن', 'نظافة'];
const showDateStart = new Date(Date.UTC(2026, 10, 18));
const showDateEnd = new Date(Date.UTC(2026, 11, 31));
const slotCount = 3;
const seatRows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const priceBands = {
  '2D ATMOS': [32, 34, 36, 38, 40, 42, 44, 46, 48, 40],
  '3D': [45, 48, 50, 52, 55, 58, 60, 55, 50, 57],
  IMAX: [65, 68, 72, 75, 78, 80, 85, 70, 75, 82],
};

function ymd(date) {
  return date.toISOString().slice(0, 10);
}

function datePlusDays(date, days) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function timeString(day, minuteOfDay) {
  const nextDay = Math.floor(minuteOfDay / 1440);
  const minute = minuteOfDay % 1440;
  const hourText = String(Math.floor(minute / 60)).padStart(2, '0');
  const minuteText = String(minute % 60).padStart(2, '0');
  return `${ymd(datePlusDays(day, nextDay))} ${hourText}:${minuteText}`;
}

function buildShowtimes(halls) {
  const rows = [];
  let showtimeId = 1;
  for (let day = new Date(showDateStart), dayIndex = 0; day <= showDateEnd; day = datePlusDays(day, 1), dayIndex += 1) {
    const showDate = ymd(day);
    const eligibleMovies = movies.filter((movie) => movie.releaseDate <= showDate);
    for (const hall of halls) {
      for (let slot = 0; slot < slotCount; slot += 1) {
        const movieIndex = (hall.hallId * 7 + hall.cinemaId * 11 + dayIndex * 3 + slot * 5) % eligibleMovies.length;
        const movie = eligibleMovies[movieIndex];
        const startMinute = slot === 0
          ? 600 + ((hall.hallId * 3 + hall.cinemaId * 5 + dayIndex * 7) % 8) * 15
          : slot === 1
            ? 900 + ((hall.hallId * 5 + hall.cinemaId * 7 + dayIndex * 3) % 11) * 15
            : (() => {
                const earliest = 1245;
                const latest = Math.floor(Math.min(1439, 1560 - movie.duration) / 15) * 15;
                const numberOfChoices = Math.floor((latest - earliest) / 15) + 1;
                return earliest + ((hall.hallId * 7 + hall.cinemaId * 11 + dayIndex * 5) % numberOfChoices) * 15;
              })();
        const band = priceBands[hall.hallType];
        const priceIndex = (hall.cinemaId * 3 + hall.hallNumber * 2 + dayIndex + slot * 7) % band.length;
        rows.push({
          showtimeId: showtimeId++,
          movieId: movie.id,
          hallId: hall.hallId,
          showDate,
          startTime: timeString(day, startMinute),
          endTime: timeString(day, startMinute + movie.duration),
          ticketPrice: band[priceIndex],
        });
      }
    }
  }
  return rows;
}

async function main() {
  const connection = await oracledb.getConnection({
    user: process.env.ORACLE_USER,
    password: process.env.ORACLE_PASSWORD,
    connectString: process.env.ORACLE_CONNECT_STRING,
  });

  try {
    const tableNames = ['CINEMAS', 'CINEMA_HALLS', 'EMPLOYEES', 'CUSTOMERS', 'MOVIES', 'HALL_SEATS', 'SHOWTIMES', 'BOOKINGS'];
    for (const table of tableNames) {
      const result = await connection.execute(`SELECT COUNT(*) FROM ${table}`);
      if (Number(result.rows[0][0]) !== 0) {
        throw new Error(`Seed stopped: ${table} is not empty; no rows were inserted.`);
      }
    }

    const cinemas = cinemaSpecs.map(([name, location], index) => ({
      id: index + 1,
      name,
      city: 'جيزان',
      location,
      phone: `05000002${String(index + 1).padStart(2, '0')}`,
    }));

    const halls = [];
    let hallId = 1;
    for (const cinema of cinemas) {
      for (let hallNumber = 1; hallNumber <= 15; hallNumber += 1) {
        const hallType = hallNumber <= 10 ? '2D ATMOS' : hallNumber <= 12 ? '3D' : 'IMAX';
        halls.push({
          hallId: hallId++,
          cinemaId: cinema.id,
          hallNumber,
          hallName: `قاعة ${String(hallNumber).padStart(2, '0')}`,
          hallType,
          capacity: 104,
        });
      }
    }

    const employees = [];
    for (const cinema of cinemas) {
      for (let withinCinema = 0; withinCinema < 10; withinCinema += 1) {
        const employeeId = (cinema.id - 1) * 10 + withinCinema + 1;
        employees.push({
          id: employeeId,
          firstName: `موظف ${String(employeeId).padStart(3, '0')}`,
          lastName: 'مشهد',
          jobTitle: jobs[withinCinema],
          salary: 5000 + ((employeeId * 137) % 3500),
          phone: `05000001${String(employeeId).padStart(2, '0')}`,
          cinemaId: cinema.id,
        });
      }
    }

    const customers = Array.from({ length: 100 }, (_, index) => ({
      id: index + 1,
      firstName: firstNames[index % firstNames.length],
      lastName: familyNames[Math.floor(index / firstNames.length) % familyNames.length],
      phone: `050000${String(index + 1).padStart(4, '0')}`,
    }));

    const movieRows = movies.map((movie, index) => ({
      id: index + 1,
      name: movie.name,
      genre: movie.genre,
      duration: movie.duration,
      releaseDate: movie.releaseDate,
      language: movie.language,
    }));

    const hallSeats = halls.flatMap((hall) => seatRows.flatMap((rowLabel) =>
      Array.from({ length: 13 }, (_, index) => ({
        hallId: hall.hallId,
        rowLabel,
        seatNumber: index + 1,
        seatPosition: index + 1,
        seatType: 'STANDARD',
        isActive: 'Y',
      })),
    ));
    const showtimes = buildShowtimes(halls);

    await connection.executeMany(
      `INSERT INTO Cinemas (Cinema_ID, Cinema_Name, City, Location, Phone)
       VALUES (:id, :name, :city, :location, :phone)`,
      cinemas,
    );
    await connection.executeMany(
      `INSERT INTO Cinema_Halls (Hall_ID, Hall_Name, Capacity, Hall_Type, Cinema_ID)
       VALUES (:hallId, :hallName, :capacity, :hallType, :cinemaId)`,
      halls.map(({ hallId, hallName, capacity, hallType, cinemaId }) => ({ hallId, hallName, capacity, hallType, cinemaId })),
    );
    await connection.executeMany(
      `INSERT INTO Employees (Employee_ID, First_Name, Last_Name, Job_Title, Salary, Phone, Cinema_ID)
       VALUES (:id, :firstName, :lastName, :jobTitle, :salary, :phone, :cinemaId)`,
      employees,
    );
    await connection.executeMany(
      `INSERT INTO Customers (Customer_ID, First_Name, Last_Name, Phone)
       VALUES (:id, :firstName, :lastName, :phone)`,
      customers,
    );
    await connection.executeMany(
      `INSERT INTO Movies (Movie_ID, Movie_Name, Genre, Duration, Release_Date, Language)
       VALUES (:id, :name, :genre, :duration, TO_DATE(:releaseDate, 'YYYY-MM-DD'), :language)`,
      movieRows,
    );
    await connection.executeMany(
      `INSERT INTO Hall_Seats (Hall_ID, Row_Label, Seat_Number, Seat_Position, Seat_Type, Is_Active)
       VALUES (:hallId, :rowLabel, :seatNumber, :seatPosition, :seatType, :isActive)`,
      hallSeats,
    );
    await connection.executeMany(
      `INSERT INTO Showtimes (Showtime_ID, Movie_ID, Hall_ID, Show_Date, Start_Time, End_Time, Ticket_Price)
       VALUES (:showtimeId, :movieId, :hallId, TO_DATE(:showDate, 'YYYY-MM-DD'),
               TO_DATE(:startTime, 'YYYY-MM-DD HH24:MI'), TO_DATE(:endTime, 'YYYY-MM-DD HH24:MI'), :ticketPrice)`,
      showtimes,
    );

    const expected = {
      CINEMAS: 5,
      CINEMA_HALLS: 75,
      EMPLOYEES: 50,
      CUSTOMERS: 100,
      MOVIES: 20,
      HALL_SEATS: 7800,
      SHOWTIMES: 9900,
      BOOKINGS: 0,
    };
    for (const [table, count] of Object.entries(expected)) {
      const result = await connection.execute(`SELECT COUNT(*) FROM ${table}`);
      if (Number(result.rows[0][0]) !== count) {
        throw new Error(`Seed validation failed for ${table}; transaction rolled back.`);
      }
    }

    const cinemaHallCounts = await connection.execute(
      `SELECT c.Cinema_ID, COUNT(h.Hall_ID),
              SUM(CASE WHEN h.Hall_Type = '2D ATMOS' THEN 1 ELSE 0 END),
              SUM(CASE WHEN h.Hall_Type = '3D' THEN 1 ELSE 0 END),
              SUM(CASE WHEN h.Hall_Type = 'IMAX' THEN 1 ELSE 0 END)
         FROM Cinemas c JOIN Cinema_Halls h ON h.Cinema_ID = c.Cinema_ID
        GROUP BY c.Cinema_ID ORDER BY c.Cinema_ID`,
    );
    if (cinemaHallCounts.rows.length !== 5 || cinemaHallCounts.rows.some((row) =>
      Number(row[1]) !== 15 || Number(row[2]) !== 10 || Number(row[3]) !== 2 || Number(row[4]) !== 3)) {
      throw new Error('Hall type distribution validation failed; transaction rolled back.');
    }

    await connection.commit();
    console.log('Seed complete: 5 cinemas, 75 halls, 7,800 seats, 50 employees, 100 customers, 20 movies, 9,900 future showtimes, 0 bookings.');
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.close();
  }
}

main().catch((error) => {
  console.error(`Seed failed${error.code ? ` (${error.code})` : ''}: ${error.message}`);
  process.exitCode = 1;
});
