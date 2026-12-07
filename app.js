const airports = {
  MUC: { name: "München", latitude: 48.3538, longitude: 11.7861 },
  BER: { name: "Berlin Brandenburg", latitude: 52.3667, longitude: 13.5033 },
  DUS: { name: "Düsseldorf", latitude: 51.2895, longitude: 6.7668 },
  HAM: { name: "Hamburg", latitude: 53.6331, longitude: 9.9882 },
  STR: { name: "Stuttgart", latitude: 48.6899, longitude: 9.22196 },
};

const weatherContainer = document.querySelector("#weather");
const airportButtons = document.querySelectorAll("[data-airport]");
const forecastDateSelect = document.querySelector("#forecast-date");
const forecastHourSelect = document.querySelector("#forecast-hour");
const forecastTimeInput = document.querySelector("#forecast-time");
let selectedAirport = "MUC";
let latestWeatherData;
let latestWeatherByAirport = {};
let lastWeatherFetchAt = 0;
let lastWeatherUpdatedAt;
let hourlyRefreshTimeout;

function toLocalDateTimeValue(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:00`;
}

function updateForecastWindow() {
  const firstForecastHour = new Date();
  firstForecastHour.setMinutes(0, 0, 0);
  forecastTimeInput.min = toLocalDateTimeValue(firstForecastHour);

  const today = new Date();
  const lastForecastDay = new Date(today);
  lastForecastDay.setDate(lastForecastDay.getDate() + 3);
  lastForecastDay.setHours(23, 0, 0, 0);
  const lastDayOfMonth = new Date(
    today.getFullYear(),
    today.getMonth() + 1,
    0,
    23,
  );
  forecastTimeInput.max = toLocalDateTimeValue(
    lastForecastDay < lastDayOfMonth ? lastForecastDay : lastDayOfMonth,
  );

  const firstDate = forecastTimeInput.min.slice(0, 10);
  const lastDate = forecastTimeInput.max.slice(0, 10);
  if (firstDate > lastDate) {
    forecastDateSelect.replaceChildren();
    forecastHourSelect.replaceChildren();
    forecastDateSelect.disabled = true;
    forecastHourSelect.disabled = true;
    forecastTimeInput.value = "";
    return;
  }

  forecastDateSelect.disabled = false;
  forecastHourSelect.disabled = false;
  const [previousDate, previousTime = ""] = forecastTimeInput.value.split("T");
  const selectedDate =
    previousDate >= firstDate && previousDate <= lastDate ? previousDate : firstDate;

  forecastDateSelect.innerHTML = "";
  const dateCursor = new Date(`${firstDate}T12:00:00`);
  const finalDate = new Date(`${lastDate}T12:00:00`);
  while (dateCursor <= finalDate) {
    const dateValue = toLocalDateTimeValue(dateCursor).slice(0, 10);
    const option = document.createElement("option");
    option.value = dateValue;
    option.textContent = new Intl.DateTimeFormat("de-DE", {
      weekday: "short",
      day: "numeric",
      month: "long",
    }).format(dateCursor);
    forecastDateSelect.append(option);
    dateCursor.setDate(dateCursor.getDate() + 1);
  }

  forecastDateSelect.value = selectedDate;
  forecastHourSelect.innerHTML = "";
  const availableHours = [];
  for (let hour = 0; hour < 24; hour += 1) {
    const timeValue = `${String(hour).padStart(2, "0")}:00`;
    const dateTimeValue = `${selectedDate}T${timeValue}`;
    const option = document.createElement("option");
    option.value = timeValue;
    option.textContent = timeValue;
    option.disabled =
      dateTimeValue < forecastTimeInput.min || dateTimeValue > forecastTimeInput.max;
    forecastHourSelect.append(option);
    if (!option.disabled) availableHours.push(timeValue);
  }

  const selectedHour = availableHours.includes(previousTime) ? previousTime : availableHours[0];
  forecastHourSelect.value = selectedHour;
  forecastTimeInput.value = `${selectedDate}T${selectedHour}`;
}

updateForecastWindow();

function weatherDescription(code) {
  if (code === 0) return ["Klar", "☀️"];
  if (code <= 3) return ["Bewölkt", "⛅"];
  if (code <= 48) return ["Nebelig", "🌫️"];
  if (code <= 57) return ["Nieselregen", "🌦️"];
  if (code <= 67) return ["Regen", "🌧️"];
  if (code <= 77) return ["Schnee", "🌨️"];
  if (code <= 82) return ["Regenschauer", "🌦️"];
  if (code <= 86) return ["Schneeschauer", "🌨️"];
  if (code <= 99) return ["Gewitter", "⛈️"];
  return ["Unbekannt", "🌡️"];
}

function formatDay(dateString) {
  return new Intl.DateTimeFormat("de-DE", { weekday: "short" }).format(
    new Date(`${dateString}T12:00:00`),
  );
}

function formatTemperature(temperature) {
  return new Intl.NumberFormat("de-DE", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(temperature);
}

function temperatureAlerts(temperature) {
  const alerts = [];
  if (temperature >= 5.1) {
    alerts.push({ message: "Gas path cleaning", className: "alert-green" });
  }
  if (temperature < 0) {
    alerts.push({ message: "Cold weather procedure", className: "alert-cold" });
  }
  if (temperature < 5) {
    alerts.push({ message: "No gas path cleaning", className: "alert-red" });
  }
  return alerts;
}

async function loadWeather(code) {
  updateForecastWindow();
  lastWeatherFetchAt = Date.now();
  weatherContainer.innerHTML = '<div class="loading">Wetterdaten werden geladen…</div>';

  try {
    const entries = await Promise.all(
      Object.entries(airports).map(async ([airportCode, airport]) => {
        const params = new URLSearchParams({
          latitude: airport.latitude,
          longitude: airport.longitude,
          current: "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m",
          hourly: "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,precipitation_probability,weather_code,wind_speed_10m",
          daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
          timezone: "Europe/Berlin",
          forecast_days: "4",
        });
        const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
        if (!response.ok) throw new Error(`HTTP ${response.status} for ${airportCode}`);
        return [airportCode, await response.json()];
      }),
    );
    latestWeatherByAirport = Object.fromEntries(entries);
    latestWeatherData = latestWeatherByAirport;
    lastWeatherUpdatedAt = new Date();
    renderAllStations();
  } catch (error) {
    weatherContainer.innerHTML =
      '<div class="error">Die Wetterdaten konnten nicht geladen werden.<br>Bitte prüfe deine Internetverbindung.</div>';
    console.error(error);
  }
}

function renderAllStations() {
  updateForecastWindow();
  if (!forecastTimeInput.value) {
    weatherContainer.innerHTML =
      '<div class="error">Für den Rest dieses Monats ist keine zukünftige Vorhersagestunde verfügbar.</div>';
    return;
  }

  const [date, time] = forecastTimeInput.value.split("T");
  const displayDate = new Intl.DateTimeFormat("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(`${date}T12:00:00`));

  const stationBlocks = Object.entries(airports)
    .map(([code, airport]) => {
      const data = latestWeatherByAirport[code];
      if (!data) return "";

      const hourIndex = data.hourly.time.indexOf(`${date}T${time}`);
      if (hourIndex === -1) return "";

      const hourly = data.hourly;
      const temperature = hourly.temperature_2m[hourIndex];
      const [condition, icon] = weatherDescription(hourly.weather_code[hourIndex]);
      const alerts = temperatureAlerts(temperature);

      const startHour =
        date === forecastTimeInput.min.slice(0, 10)
          ? forecastTimeInput.min
          : `${date}T00:00`;
      const endDate = new Date(startHour);
      endDate.setDate(endDate.getDate() + 1);
      endDate.setHours(23, 0, 0, 0);
      const endHour = toLocalDateTimeValue(endDate);

      let previousHourDate = "";
      const hourlyCards = data.hourly.time
        .map((hour, index) => ({ hour, index }))
        .filter(({ hour }) => hour >= startHour && hour <= endHour)
        .map(({ hour, index }) => {
          const hourTemperature = hourly.temperature_2m[index];
          const [, hourIcon] = weatherDescription(hourly.weather_code[index]);
          const hourAlerts = temperatureAlerts(hourTemperature);
          const hourDate = hour.slice(0, 10);
          const dayDivider =
            previousHourDate && hourDate !== previousHourDate
              ? `<div class="hour-day-divider">${new Intl.DateTimeFormat("de-DE", {
                  weekday: "short",
                  day: "numeric",
                  month: "long",
                }).format(new Date(`${hourDate}T12:00:00`))}</div>`
              : "";
          previousHourDate = hourDate;
          return `
            ${dayDivider}
            <button
              class="hour-card ${hourTemperature < 5 ? "hour-card--cold" : ""}"
              type="button"
              data-airport="${code}"
              data-forecast-hour="${hour}"
              aria-pressed="${hour === `${date}T${time}`}"
            >
              <span class="hour-time">${hour.slice(-5)}</span>
              <span class="hour-icon" aria-hidden="true">${hourIcon}</span>
              <strong>${formatTemperature(hourTemperature)}°</strong>
              <span class="hour-rain">${hourly.precipitation_probability[index]}% Regen</span>
              ${hourAlerts.map(({ message, className }) => `<span class="hour-alert ${className}">${message}</span>`).join("")}
            </button>
          `;
        })
        .join("");

      return `
        <section class="station-block" aria-labelledby="station-${code}">
          <div class="station-heading">
            <div>
              <p class="airport-name">${airport.name} · ${code}</p>
              <h2 id="station-${code}" class="station-temperature">${formatTemperature(temperature)}°</h2>
              <p class="condition">${condition}</p>
            </div>
            <div class="weather-icon" aria-hidden="true">${icon}</div>
          </div>
          ${
            alerts.length
              ? `<div class="weather-alerts">${alerts
                  .map(
                    ({ message, className }) =>
                      `<div class="weather-alert ${className}">${message}<span>${formatTemperature(temperature)} °C um ${time} Uhr</span></div>`,
                  )
                  .join("")}</div>`
              : ""
          }
          <div class="details">
            <div class="detail"><span>Gefühlt</span><strong>${formatTemperature(hourly.apparent_temperature[hourIndex])}°C</strong></div>
            <div class="detail"><span>Luftfeuchtigkeit</span><strong>${hourly.relative_humidity_2m[hourIndex]}%</strong></div>
            <div class="detail"><span>Wind</span><strong>${Math.round(hourly.wind_speed_10m[hourIndex])} km/h</strong></div>
            <div class="detail"><span>Niederschlag</span><strong>${hourly.precipitation[hourIndex]} mm</strong></div>
            <div class="detail"><span>Regenrisiko</span><strong>${hourly.precipitation_probability[hourIndex]}%</strong></div>
            <div class="detail"><span>Aktualisiert</span><strong>${new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" }).format(lastWeatherUpdatedAt)} Uhr</strong></div>
          </div>
          <h3 class="section-title">Stundenübersicht · ${displayDate}</h3>
          <div class="hourly-forecast" aria-label="${airport.name} stündliche Vorhersage">${hourlyCards}</div>
        </section>
      `;
    })
    .join("");

  weatherContainer.innerHTML = stationBlocks;
}

function renderWeather(code, data) {
  updateForecastWindow();
  if (!forecastTimeInput.value) {
    weatherContainer.innerHTML =
      '<div class="error">Für den Rest dieses Monats ist keine zukünftige Vorhersagestunde verfügbar.</div>';
    return;
  }

  const airport = airports[code];
  const [date, time] = forecastTimeInput.value.split("T");
  const hourIndex = data.hourly.time.indexOf(`${date}T${time}`);
  if (hourIndex === -1) {
    weatherContainer.innerHTML =
      '<div class="error">Für diesen Zeitpunkt sind keine Vorhersagedaten verfügbar. Bitte wähle eine Zeit innerhalb der nächsten vier Tage.</div>';
    return;
  }

  const hourly = data.hourly;
  const selectedTemperature = hourly.temperature_2m[hourIndex];
  const [condition, icon] = weatherDescription(hourly.weather_code[hourIndex]);
  const selectedAlerts = temperatureAlerts(selectedTemperature);
  const displayDate = new Intl.DateTimeFormat("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(`${date}T12:00:00`));

  const startHour =
    date === forecastTimeInput.min.slice(0, 10)
      ? forecastTimeInput.min
      : `${date}T00:00`;
  const endDate = new Date(startHour);
  endDate.setDate(endDate.getDate() + 1);
  endDate.setHours(23, 0, 0, 0);
  const endHour = toLocalDateTimeValue(endDate);
  let previousHourDate = "";
  const hourlyForecast = data.hourly.time
    .map((hour, index) => ({ hour, index }))
    .filter(({ hour }) => hour >= startHour && hour <= endHour)
    .map(({ hour, index }) => {
      const hourLabel = hour.slice(-5);
      const hourDate = hour.slice(0, 10);
      const [hourCondition, hourIcon] = weatherDescription(hourly.weather_code[index]);
      const temperature = hourly.temperature_2m[index];
      const alerts = temperatureAlerts(temperature);
      const alertLabels = alerts.map(({ message }) => message).join(", ");
      const dayDivider =
        hourDate !== previousHourDate
          ? `<div class="hour-day-divider" data-divider-date="${hourDate}">${new Intl.DateTimeFormat("de-DE", {
              weekday: "short",
              day: "numeric",
              month: "long",
            }).format(new Date(`${hourDate}T12:00:00`))}</div>`
          : "";
      previousHourDate = hourDate;
      return `
        ${dayDivider}
        <button
          class="hour-card ${temperature < 5 ? "hour-card--cold" : ""}"
          type="button"
          data-forecast-hour="${hour}"
          aria-pressed="${index === hourIndex}"
          aria-label="${hourLabel} Uhr: ${formatTemperature(temperature)} Grad, ${hourCondition}, Regenrisiko ${hourly.precipitation_probability[index]} Prozent${alertLabels ? `, ${alertLabels}` : ""}"
        >
          <span class="hour-time">${hourLabel}</span>
          <span class="hour-icon" aria-hidden="true">${hourIcon}</span>
          <strong>${formatTemperature(temperature)}°</strong>
          <span class="hour-rain">${hourly.precipitation_probability[index]}% Regen</span>
          ${alerts.map(({ message, className }) => `<span class="hour-alert ${className}">${message}</span>`).join("")}
        </button>
      `;
    })
    .join("");

  const forecast = data.daily.time
    .map((date, index) => {
      const [, forecastIcon] = weatherDescription(data.daily.weather_code[index]);
      return `
        <div class="forecast-day">
          <span class="day">${index === 0 ? "Heute" : formatDay(date)}</span>
          <span class="icon">${forecastIcon}</span>
          <span class="range">${formatTemperature(data.daily.temperature_2m_max[index])}° /
            ${formatTemperature(data.daily.temperature_2m_min[index])}°</span>
        </div>
      `;
    })
    .join("");

  weatherContainer.innerHTML = `
    <div class="overview-layout">
      <div class="current-weather">
        <div class="weather-now">
          <div>
            <p class="airport-name">${airport.name} · ${code}</p>
            <p class="forecast-time-label">${displayDate} · ${time} Uhr</p>
            <p class="temperature">${formatTemperature(hourly.temperature_2m[hourIndex])}°</p>
            <p class="condition">${condition}</p>
          </div>
          <div class="weather-icon" aria-hidden="true">${icon}</div>
        </div>
        ${
          selectedAlerts.length
            ? `<div class="weather-alerts" role="status">${selectedAlerts
                .map(
                  ({ message, className }) =>
                    `<div class="weather-alert ${className}">${message}<span>${formatTemperature(selectedTemperature)} °C um ${time} Uhr</span></div>`,
                )
                .join("")}</div>`
            : ""
        }
        <div class="details">
          <div class="detail"><span>Gefühlt</span><strong>${formatTemperature(hourly.apparent_temperature[hourIndex])}°C</strong></div>
          <div class="detail"><span>Luftfeuchtigkeit</span><strong>${hourly.relative_humidity_2m[hourIndex]}%</strong></div>
          <div class="detail"><span>Wind</span><strong>${Math.round(hourly.wind_speed_10m[hourIndex])} km/h</strong></div>
          <div class="detail"><span>Niederschlag</span><strong>${hourly.precipitation[hourIndex]} mm</strong></div>
          <div class="detail"><span>Regenrisiko</span><strong>${hourly.precipitation_probability[hourIndex]}%</strong></div>
          <div class="detail"><span>Aktualisiert</span><strong>${new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" }).format(lastWeatherUpdatedAt)} Uhr</strong></div>
        </div>
      </div>
      <div class="hourly-overview">
        <h2 class="section-title">Stundenübersicht · ${displayDate}</h2>
        <div class="hourly-forecast" aria-label="Stündliche Vorhersage für ${displayDate}">${hourlyForecast}</div>
      </div>
    </div>
    <h2 class="section-title">4-Tage-Vorschau</h2>
    <div class="forecast" aria-label="4-Tage-Vorschau">${forecast}</div>
  `;

  const hourlyScroller = weatherContainer.querySelector(".hourly-forecast");
  if (hourlyScroller) {
    window.requestAnimationFrame(() => {
      if (date === forecastTimeInput.min.slice(0, 10)) {
        hourlyScroller.scrollLeft = 0;
      } else {
        const selectedCard = Array.from(
          hourlyScroller.querySelectorAll("[data-forecast-hour]"),
        ).find((card) => card.dataset.forecastHour === `${date}T${time}`);
        if (selectedCard) {
          hourlyScroller.scrollLeft = selectedCard.offsetLeft - hourlyScroller.offsetLeft;
        }
      }
    });

    let midnightScrollTimeout;
    hourlyScroller.addEventListener("scroll", () => {
      window.clearTimeout(midnightScrollTimeout);
      midnightScrollTimeout = window.setTimeout(() => {
        const scrollerRect = hourlyScroller.getBoundingClientRect();
        let nearestCard;
        let nearestDistance = Number.POSITIVE_INFINITY;

        hourlyScroller.querySelectorAll("[data-forecast-hour]").forEach((card) => {
          const cardRect = card.getBoundingClientRect();
          const distance = Math.abs(cardRect.left - scrollerRect.left);
          if (distance < nearestDistance) {
            nearestDistance = distance;
            nearestCard = card;
          }
        });

        if (
          nearestCard &&
          nearestCard.dataset.forecastHour.endsWith("T00:00") &&
          nearestCard.dataset.forecastHour !== forecastTimeInput.value
        ) {
          const [nextDate, nextTime] = nearestCard.dataset.forecastHour.split("T");
          forecastDateSelect.value = nextDate;
          forecastHourSelect.value = nextTime;
          forecastTimeInput.value = nearestCard.dataset.forecastHour;
          renderWeather(selectedAirport, latestWeatherData);
        }
      }, 120);
    });
  }
}

airportButtons.forEach((button) => {
  button.addEventListener("click", () => {
    airportButtons.forEach((item) => item.setAttribute("aria-pressed", "false"));
    button.setAttribute("aria-pressed", "true");
    selectedAirport = button.dataset.airport;
    loadWeather(selectedAirport);
  });
});

function updateSelectedForecast() {
  forecastTimeInput.value = `${forecastDateSelect.value}T${forecastHourSelect.value}`;
  if (Object.keys(latestWeatherByAirport).length) {
    renderAllStations();
  } else {
    loadWeather(selectedAirport);
  }
}

forecastDateSelect.addEventListener("change", updateSelectedForecast);
forecastHourSelect.addEventListener("change", updateSelectedForecast);

weatherContainer.addEventListener("click", (event) => {
  const hourButton = event.target.closest("[data-forecast-hour]");
  if (!hourButton) return;

  const [date, time] = hourButton.dataset.forecastHour.split("T");
  forecastTimeInput.value = `${date}T${time}`;
  updateForecastWindow();
  renderAllStations();
});

function scheduleHourlyRefresh() {
  const now = new Date();
  const nextHour = new Date(now);
  nextHour.setHours(now.getHours() + 1, 0, 0, 0);
  hourlyRefreshTimeout = window.setTimeout(() => {
    void loadWeather(selectedAirport);
    scheduleHourlyRefresh();
  }, nextHour.getTime() - now.getTime());
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && Date.now() - lastWeatherFetchAt >= 60 * 60 * 1000) {
    void loadWeather(selectedAirport);
  }
});

loadWeather(selectedAirport);
scheduleHourlyRefresh();
