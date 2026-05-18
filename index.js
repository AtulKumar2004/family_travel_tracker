import express from "express";
import bodyParser from "body-parser";
import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

const db = process.env.DATABASE_URL
  ? new pg.Client({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : false,
    })
  : new pg.Client({
      user: process.env.PGUSER || "postgres",
      host: process.env.PGHOST || "localhost",
      database: process.env.PGDATABASE || "world",
      password: process.env.PGPASSWORD,
      port: process.env.PGPORT ? Number(process.env.PGPORT) : 5432,
    });
db.connect();

app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static("public"));

let set = 0;

let users = [];
let currentUser = 1;
async function checkVisisted() {
  const result = await db.query("SELECT country_code FROM visited_countries WHERE user_id = $1", [currentUser]);
  let countries = [];
  result.rows.forEach((country) => {
    countries.push(country.country_code);
  });
  return countries;
}
app.get("/", async (req, res) => {
  if(set != 1){
    currentUser = 1;
  }
  set = 0;
  const countries = await checkVisisted();
  db.query("SELECT * FROM users", (err, res) => {
    if (err) {
      console.error("Error executing the query", (err.stack));
    } else {
      users = res.rows;
    }
  });
  let currentColor = await db.query("SELECT color FROM users WHERE id=$1", [currentUser]);
  res.render("index.ejs", {
    countries: countries,
    total: countries.length,
    users: users,
    color: currentColor.rows[0].color,
  });
});
app.post("/add", async (req, res) => {
  const input = req.body["country"];
  if(input == "") {
    console.log("Please enter a valid country name");
    set = 1;
    res.redirect("/");
  } else {
    try {
      const result = await db.query(
        "SELECT country_code FROM countries WHERE LOWER(country_name) LIKE $1 || '%';",
        [input.toLowerCase()]
      );
      const data = result.rows[0];
      const countryCode = data.country_code;
      try {
        await db.query(
          "INSERT INTO visited_countries (country_code,user_id) VALUES ($1,$2)",
          [countryCode, currentUser]
        );
        set = 1;
        res.redirect("/");
      } catch (err) {
        console.error("This country has already been added! Please add a different country");
        let countries = await checkVisisted();
        let currentColor = await db.query("SELECT color FROM users WHERE id=$1", [currentUser]);
        res.render("index.ejs", {
          error: "This country has already been added! Please add a different country",
          countries: countries,
          total: countries.length,
          users: users,
          color: currentColor.rows[0].color,
        });
      }
    } catch (err) {
      console.error("Please enter a valid country name");
      let countries = await checkVisisted();
      let currentColor = await db.query("SELECT color FROM users WHERE id=$1", [currentUser]);
      res.render("index.ejs", {
        error: "Please enter a valid country name",
        countries: countries,
        total: countries.length,
        users: users,
        color: currentColor.rows[0].color,
      });
    }
  }
});
app.post("/user", async (req, res) => {
  if (req.body.add == 'new') {
    res.render("new.ejs");
  } else {
    const userid = req.body.user;
    const result = await db.query("SELECT color FROM users WHERE id=$1", [userid]);
    console.log(result.rows[0].color);
    let color = result.rows[0].color;
    let countries = [];
    const countryCode = await db.query("SELECT country_code FROM visited_countries WHERE user_id=$1", [userid]);
    console.log(countryCode.rows);
    countryCode.rows.forEach(cc => {
      countries.push(cc.country_code);
    });
    currentUser = userid;
    res.render("index.ejs", {
      countries: countries,
      total: countries.length,
      users: users,
      color: color,
    });
  }
});

app.post("/new", async (req, res) => {
  //Hint: The RETURNING keyword can return the data that was inserted.
  //https://www.postgresql.org/docs/current/dml-returning.html
  console.log(users);
  db.query("INSERT INTO users (name,color) VALUES($1,$2)",[req.body.name,req.body.color]);
  currentUser = 1;
  set = 1;
  res.redirect("/");
});

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
