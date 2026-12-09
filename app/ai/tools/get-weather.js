const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

const WEATHER_CODES = {
  0: "clear",
  1: "mainly clear",
  2: "partly cloudy",
  3: "overcast",
  45: "fog",
  48: "depositing rime fog",
  51: "light drizzle",
  53: "drizzle",
  55: "heavy drizzle",
  61: "light rain",
  63: "rain",
  65: "heavy rain",
  71: "light snow",
  73: "snow",
  75: "heavy snow",
  80: "rain showers",
  81: "rain showers",
  82: "heavy rain showers",
  95: "thunderstorm",
};

function toFahrenheit(celsius) {
  return (celsius * 9) / 5 + 32;
}

async function execute(input) {
  const location = input && input.location;
  if (!location || typeof location !== "string") {
    throw new Error("location is required");
  }

  const unit = input.unit === "fahrenheit" ? "fahrenheit" : "celsius";
  const geoResponse = await fetch(
    `${GEOCODING_URL}?name=${encodeURIComponent(location)}&count=1&language=en&format=json`,
  );
  if (!geoResponse.ok) {
    throw new Error(`Failed to geocode location: ${geoResponse.status}`);
  }

  const geo = await geoResponse.json();
  const place = geo.results && geo.results[0];
  if (!place) {
    throw new Error(`Location not found: ${location}`);
  }

  const forecastResponse = await fetch(
    `${FORECAST_URL}?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code&timezone=auto`,
  );
  if (!forecastResponse.ok) {
    throw new Error(`Failed to fetch weather: ${forecastResponse.status}`);
  }

  const forecast = await forecastResponse.json();
  const current = forecast.current || {};
  const celsius = current.temperature_2m;
  const temperature = unit === "fahrenheit" ? toFahrenheit(celsius) : celsius;

  return {
    location: place.name,
    country: place.country,
    temperature,
    unit,
    condition: WEATHER_CODES[current.weather_code] || "unknown",
  };
}

module.exports = {
  name: "get-weather",
  description: "获取一个城市的天气情况",
  inputSchema: {
    type: "object",
    properties: {
      location: {
        type: "string",
        description: "城市名字, 例如 北京 上海 广州 深圳 等",
      },
      unit: {
        type: "string",
        enum: ["celsius", "fahrenheit"],
        default: "celsius",
        description:
          "温度单位。celsius 表示摄氏度(°C), fahrenheit 表示华氏度(°F)。不传时默认 celsius。",
      },
    },
    required: ["location"],
  },
  execute,
  source: "builtin",
};
