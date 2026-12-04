const chartPalette = [
  "#0f766e",
  "#2563eb",
  "#f59e0b",
  "#dc2626",
  "#7c3aed",
  "#0891b2",
  "#64748b",
  "#22c55e",
];

const chartDefaults = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      labels: {
        boxWidth: 14,
        color: "#263241",
        font: {
          size: 12,
        },
      },
    },
  },
  scales: {
    x: {
      ticks: { color: "#526173" },
      grid: { color: "#edf1f5" },
    },
    y: {
      beginAtZero: true,
      ticks: { color: "#526173" },
      grid: { color: "#edf1f5" },
    },
  },
};

const charts = {};
let selectedLocation = "";

async function fetchJson(endpoint) {
  const response = await fetch(endpoint);

  if (response.status === 401) {
    window.location.href = "/login";
    return null;
  }

  if (!response.ok) {
    throw new Error(`${endpoint} returned ${response.status}`);
  }

  return response.json();
}

function withFilters(endpoint) {
  if (!selectedLocation) {
    return endpoint;
  }

  const separator = endpoint.includes("?") ? "&" : "?";
  return `${endpoint}${separator}location=${encodeURIComponent(selectedLocation)}`;
}

function showError(error) {
  const errorBox = document.getElementById("errorBox");
  errorBox.hidden = false;
  errorBox.textContent = `Dashboard error: ${error.message}`;
}

function createBarChart(canvasId, labels, values, label, colorIndex = 0) {
  if (charts[canvasId]) {
    charts[canvasId].destroy();
  }

  charts[canvasId] = new Chart(document.getElementById(canvasId), {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label,
          data: values,
          backgroundColor: chartPalette[colorIndex % chartPalette.length],
          borderRadius: 6,
        },
      ],
    },
    options: chartDefaults,
  });
}

function createPieChart(canvasId, labels, values, label) {
  if (charts[canvasId]) {
    charts[canvasId].destroy();
  }

  charts[canvasId] = new Chart(document.getElementById(canvasId), {
    type: "doughnut",
    data: {
      labels,
      datasets: [
        {
          label,
          data: values,
          backgroundColor: ["#16a34a", "#dc2626", "#94a3b8"],
          borderColor: "#ffffff",
          borderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: chartDefaults.plugins,
      cutout: "58%",
    },
  });
}

function createDoughnutChart(canvasId, labels, values, label, colorOffset = 0) {
  if (charts[canvasId]) {
    charts[canvasId].destroy();
  }

  charts[canvasId] = new Chart(document.getElementById(canvasId), {
    type: "doughnut",
    data: {
      labels,
      datasets: [
        {
          label,
          data: values,
          backgroundColor: labels.map(
            (_, index) => chartPalette[(index + colorOffset) % chartPalette.length]
          ),
          borderColor: "#ffffff",
          borderWidth: 3,
          hoverOffset: 8,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "62%",
      plugins: {
        ...chartDefaults.plugins,
        legend: {
          position: "bottom",
          labels: {
            boxWidth: 14,
            color: "#263241",
            font: { size: 12 },
            padding: 16,
          },
        },
      },
    },
  });
}

function createPolarChart(canvasId, labels, values, label, colorOffset = 0) {
  if (charts[canvasId]) {
    charts[canvasId].destroy();
  }

  charts[canvasId] = new Chart(document.getElementById(canvasId), {
    type: "polarArea",
    data: {
      labels,
      datasets: [
        {
          label,
          data: values,
          backgroundColor: labels.map(
            (_, index) => `${chartPalette[(index + colorOffset) % chartPalette.length]}cc`
          ),
          borderColor: "#ffffff",
          borderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: chartDefaults.plugins,
      scales: {
        r: {
          ticks: { color: "#526173", backdropColor: "transparent" },
          grid: { color: "#edf1f5" },
        },
      },
    },
  });
}

function createRadarChart(canvasId, labels, values, label) {
  if (charts[canvasId]) {
    charts[canvasId].destroy();
  }

  charts[canvasId] = new Chart(document.getElementById(canvasId), {
    type: "radar",
    data: {
      labels,
      datasets: [
        {
          label,
          data: values,
          borderColor: "#0891b2",
          backgroundColor: "rgba(8, 145, 178, 0.18)",
          pointBackgroundColor: "#0891b2",
          borderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: chartDefaults.plugins,
      scales: {
        r: {
          beginAtZero: true,
          ticks: { color: "#526173", backdropColor: "transparent" },
          grid: { color: "#edf1f5" },
          pointLabels: { color: "#526173" },
        },
      },
    },
  });
}

function createHorizontalBarChart(canvasId, labels, values, label, colorIndex = 0) {
  if (charts[canvasId]) {
    charts[canvasId].destroy();
  }

  charts[canvasId] = new Chart(document.getElementById(canvasId), {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label,
          data: values,
          backgroundColor: labels.map(
            (_, index) => chartPalette[(index + colorIndex) % chartPalette.length]
          ),
          borderRadius: 6,
        },
      ],
    },
    options: {
      ...chartDefaults,
      indexAxis: "y",
      plugins: {
        ...chartDefaults.plugins,
        legend: { display: false },
      },
      scales: {
        x: {
          beginAtZero: true,
          ticks: { color: "#526173" },
          grid: { color: "#edf1f5" },
        },
        y: {
          ticks: { color: "#526173" },
          grid: { display: false },
        },
      },
    },
  });
}

function createLineChart(canvasId, labels, values) {
  if (charts[canvasId]) {
    charts[canvasId].destroy();
  }

  charts[canvasId] = new Chart(document.getElementById(canvasId), {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Temperature",
          data: values,
          borderColor: "#dc2626",
          backgroundColor: "rgba(220, 38, 38, 0.14)",
          borderWidth: 2,
          pointRadius: 2,
          tension: 0.3,
          fill: true,
        },
      ],
    },
    options: chartDefaults,
  });
}

function formatTimeLabel(value) {
  return new Date(value).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function loadDashboard() {
  try {
    document.getElementById("errorBox").hidden = true;
    selectedLocation = document.getElementById("locationFilter").value;
    document.getElementById("activeFilterLabel").textContent = selectedLocation
      ? `Showing ${selectedLocation}`
      : "Showing all locations";

    const [
      summary,
      recordCount,
      avgTemperature,
      avgHumidity,
      avgLightLevel,
      fanStatusCounts,
      lightStatusCounts,
      fanSpeedDistribution,
      recordsByDeviceType,
      recordsByLocation,
      maxTemperatureByLocation,
      temperatureTrend,
    ] = await Promise.all([
      fetchJson(withFilters("/analytics/summary")),
      fetchJson(withFilters("/analytics/record-count")),
      fetchJson(withFilters("/analytics/avg-temperature")),
      fetchJson(withFilters("/analytics/avg-humidity")),
      fetchJson(withFilters("/analytics/avg-light-level")),
      fetchJson(withFilters("/analytics/fan-status-counts")),
      fetchJson(withFilters("/analytics/light-status-counts")),
      fetchJson(withFilters("/analytics/fan-speed-distribution")),
      fetchJson(withFilters("/analytics/records-by-device-type")),
      fetchJson(withFilters("/analytics/records-by-location")),
      fetchJson(withFilters("/analytics/max-temperature-by-location")),
      fetchJson(withFilters("/analytics/temperature-trend")),
    ]);

    if (!summary || !recordCount) {
      return;
    }

    document.getElementById("recordCount").textContent =
      recordCount.count.toLocaleString();
    document.getElementById("kpiTotalRecords").textContent =
      summary.totalRecords.toLocaleString();
    document.getElementById("kpiFanOn").textContent =
      summary.fanOnCount.toLocaleString();
    document.getElementById("kpiLightOn").textContent =
      summary.lightOnCount.toLocaleString();
    document.getElementById("kpiMaxTemperature").textContent =
      summary.maxTemperature === null
        ? "N/A"
        : `${summary.maxTemperature}°C ${summary.maxTemperatureLocation ? `(${summary.maxTemperatureLocation})` : ""}`;
    document.getElementById("kpiLatestReading").textContent =
      summary.latestReadingId || "N/A";
    document.getElementById("lastUpdated").textContent =
      `Last updated: ${new Date().toLocaleTimeString()}`;

    createBarChart(
      "avgTemperatureChart",
      avgTemperature.map((item) => item.Location),
      avgTemperature.map((item) => item.averageTemperature),
      "Average Temperature",
      0
    );

    createBarChart(
      "avgHumidityChart",
      avgHumidity.map((item) => item.Location),
      avgHumidity.map((item) => item.averageHumidity),
      "Average Humidity",
      1
    );

    createBarChart(
      "avgLightLevelChart",
      avgLightLevel.map((item) => item.Location),
      avgLightLevel.map((item) => item.averageLightLevel),
      "Average Light Level",
      2
    );

    createPieChart(
      "fanStatusChart",
      fanStatusCounts.map((item) => item.FanStatus),
      fanStatusCounts.map((item) => item.count),
      "Fan Status"
    );

    createPieChart(
      "lightStatusChart",
      lightStatusCounts.map((item) => item.LightStatus),
      lightStatusCounts.map((item) => item.count),
      "Light Status"
    );

    createHorizontalBarChart(
      "fanSpeedChart",
      fanSpeedDistribution.map((item) => `Speed ${item.FanSpeed}`),
      fanSpeedDistribution.map((item) => item.count),
      "Records",
      5
    );

    createDoughnutChart(
      "deviceTypeChart",
      recordsByDeviceType.map((item) => item.DeviceType),
      recordsByDeviceType.map((item) => item.count),
      "Records",
      6
    );

    createHorizontalBarChart(
      "locationChart",
      recordsByLocation.map((item) => item.Location),
      recordsByLocation.map((item) => item.count),
      "Records",
      0
    );

    createBarChart(
      "maxTemperatureChart",
      maxTemperatureByLocation.map((item) => item.Location),
      maxTemperatureByLocation.map((item) => item.maxTemperature),
      "Maximum Temperature",
      3
    );

    createLineChart(
      "temperatureTrendChart",
      temperatureTrend.map((item) => formatTimeLabel(item.Timestamp)),
      temperatureTrend.map((item) => item.Temperature)
    );
  } catch (error) {
    console.error(error);
    showError(error);
  }
}

async function loadLocations() {
  const locations = await fetchJson("/analytics/locations");
  const select = document.getElementById("locationFilter");
  const existingOptions = new Set(
    Array.from(select.options).map((option) => option.value)
  );

  for (const location of locations || []) {
    if (existingOptions.has(location)) {
      continue;
    }

    const option = document.createElement("option");
    option.value = location;
    option.textContent = location;
    select.appendChild(option);
    existingOptions.add(location);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("refreshButton").addEventListener("click", loadDashboard);
  document.getElementById("locationFilter").addEventListener("change", loadDashboard);
  loadLocations().then(loadDashboard).catch(showError);
  setInterval(loadDashboard, 10000);
});
