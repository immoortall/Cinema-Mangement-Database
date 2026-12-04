-- Correct the seeded row numbers while preserving each Hall_Seats.Seat_ID
-- (and therefore preserving existing booking references).
-- The current seed uses Seat_Number values up to 20, so 100 is a safe temporary
-- offset that avoids collisions with UQ_HALL_SEAT_NUMBER during the correction.
UPDATE Hall_Seats
   SET Seat_Number = Seat_Number + 100
 WHERE Seat_Number <> Seat_Position;

UPDATE Hall_Seats
   SET Seat_Number = Seat_Position
 WHERE Seat_Number <> Seat_Position;

COMMIT;
