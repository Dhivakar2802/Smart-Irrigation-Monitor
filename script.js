/**
 * AgriFlow - Smart Irrigation Simulator
 * Core Logic Script
 */

// Application State
const state = {
    isPumpOn: false,
    moisture: 65, // Initial %
    temperature: 28, // Initial Celsius
    dryRunMode: false,
    failureMode: null, // 'sensor' or 'network'
    history: {
        labels: [],
        moistureData: [],
        tempData: []
    },
    alerts: [],
    timerId: null,
    updateSpeed: 2000 // Update every 2 seconds
};

// DOM Elements
const elements = {
    views: document.querySelectorAll('.view-section'),
    navItems: document.querySelectorAll('.nav-item'),
    moistureVal: document.getElementById('soil-moisture-val'),
    tempVal: document.getElementById('temp-val'),
    pumpStatus: document.getElementById('pump-status'),
    pumpToggle: document.getElementById('pump-toggle'),
    alertList: document.getElementById('alert-list'),
    alertCount: document.getElementById('alert-count'),
    systemHealth: document.getElementById('system-health'),
    themeToggle: document.getElementById('theme-toggle'),
    exportBtn: document.getElementById('export-btn')
};

// Chart Configuration
let mainChart;

function initChart() {
    const ctx = document.getElementById('mainChart').getContext('2d');
    
    // Create gradient
    const gradientMoisture = ctx.createLinearGradient(0, 0, 0, 400);
    gradientMoisture.addColorStop(0, 'rgba(0, 210, 255, 0.5)');
    gradientMoisture.addColorStop(1, 'rgba(0, 210, 255, 0.05)');

    mainChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [
                {
                    label: 'Soil Moisture (%)',
                    data: [],
                    borderColor: '#00d2ff',
                    backgroundColor: gradientMoisture,
                    borderWidth: 2,
                    fill: true,
                    tension: 0.4
                },
                {
                    label: 'Temperature (°C)',
                    data: [],
                    borderColor: '#eab308',
                    borderWidth: 2,
                    borderDash: [5, 5],
                    fill: false,
                    tension: 0.4,
                    yAxisID: 'y1'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 800 },
            interaction: { mode: 'index', intersect: false },
            scales: {
                x: {
                    grid: { color: 'rgba(255,255,255,0.05)' },
                    ticks: { color: '#94a3b8' }
                },
                y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    min: 0,
                    max: 100,
                    grid: { color: 'rgba(255,255,255,0.05)' },
                    ticks: { color: '#00d2ff' },
                    title: { display: true, text: 'Moisture %' }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    min: 0,
                    max: 50,
                    grid: { drawOnChartArea: false },
                    ticks: { color: '#eab308' },
                    title: { display: true, text: 'Temp °C' }
                }
            },
            plugins: {
                legend: { labels: { color: '#94a3b8' } }
            }
        }
    });
}

// Simulator Engine
const simulator = {
    start() {
        if (state.timerId) clearInterval(state.timerId);
        
        // Initial seed
        for(let i=0; i<10; i++) {
            this.generateStep(true);
        }
        
        state.timerId = setInterval(() => this.generateStep(), state.updateSpeed);
    },

    generateStep(silent = false) {
        if (state.failureMode === 'network') {
            if (!silent) this.updateUI(true); // Update UI to show stale data warning if needed
            return; // No new data comes in
        }

        const timeLabel = new Date().toLocaleTimeString('en-US', { hour12: false, hour: "numeric", minute: "numeric", second: "numeric" });

        // Logic: Moisture
        let moistureChange = 0;
        if (state.failureMode === 'sensor') {
            // Erratic behavior
            state.moisture = Math.random() > 0.5 ? 0 : 100;
            state.temperature = Math.random() * 50;
        } else {
            // Normal behavior
            if (state.isPumpOn) {
                // Pump increases moisture
                moistureChange = Math.random() * 2 + 1.5; // Rise 1.5-3.5% per tick
            } else {
                // Natural drying
                moistureChange = -(Math.random() * 0.5 + 0.1); // Drop 0.1-0.6% per tick
            }

            if (state.dryRunMode) {
                moistureChange = -5; // Rapid drying
            }

            state.moisture += moistureChange;
            state.moisture = Math.max(0, Math.min(100, state.moisture)); // Clamp 0-100

            // Temperature variation (diurnal cycle simulation simplified)
            const tempFluctuation = (Math.random() - 0.5) * 0.5;
            state.temperature += tempFluctuation;
        }

        // Update State History (Limit to last 20 points)
        state.history.labels.push(timeLabel);
        state.history.moistureData.push(state.moisture);
        state.history.tempData.push(state.temperature);

        if (state.history.labels.length > 20) {
            state.history.labels.shift();
            state.history.moistureData.shift();
            state.history.tempData.shift();
        }

        // Check Alerts
        this.checkAlerts();

        // Update UI
        if (!silent) {
            this.updateChart();
            this.updateUI();
        }
    },

    updateChart() {
        mainChart.data.labels = state.history.labels;
        mainChart.data.datasets[0].data = state.history.moistureData;
        mainChart.data.datasets[1].data = state.history.tempData;
        mainChart.update('none'); // 'none' mode for performance
    },

    updateUI(isNetworkFail = false) {
        if (isNetworkFail) {
            elements.moistureVal.innerText = "--";
            elements.tempVal.innerText = "--";
            return;
        }
        elements.moistureVal.innerText = state.moisture.toFixed(1);
        elements.tempVal.innerText = state.temperature.toFixed(1);
    },

    checkAlerts() {
        if (state.failureMode) return; // Don't spam alerts during failure tests if not needed, or handle differently

        if (state.moisture < 30 && !state.isPumpOn) {
            this.addAlert('critical', 'Critical: Low Moisture! Turn on pump.');
        } else if (state.moisture > 90 && state.isPumpOn) {
            this.addAlert('warning', 'Warning: High Moisture. Stop pump to save water.');
        }

        if (state.temperature > 40) {
            this.addAlert('warning', 'High Temperature Warning!');
        }
    },

    addAlert(type, msg) {
        // Debounce same alerts
        const lastAlert = state.alerts[0];
        if (lastAlert && lastAlert.msg === msg && (Date.now() - lastAlert.ts) < 10000) return;

        const alertObj = { type, msg, ts: Date.now() };
        state.alerts.unshift(alertObj);
        if (state.alerts.length > 5) state.alerts.pop();

        this.renderAlerts();
    },

    renderAlerts() {
        elements.alertList.innerHTML = state.alerts.map(a => `
            <li class="alert-item ${a.type}">
                <span class="time">${new Date(a.ts).toLocaleTimeString()}</span>
                <span class="msg">${a.msg}</span>
            </li>
        `).join('');
        elements.alertCount.innerText = `${state.alerts.length} Active System Events`;
    },

    togglePump(isOn) {
        state.isPumpOn = isOn;
        elements.pumpStatus.innerText = isOn ? "ON" : "OFF";
        elements.pumpStatus.parentElement.parentElement.classList.toggle('active-pump', isOn);
        
        if (isOn) this.addAlert('info', 'Pump Activated Manually');
        else this.addAlert('info', 'Pump Deactivated');
    },

    toggleFailure(mode) {
        if (state.failureMode === mode) {
            // disable
            state.failureMode = null;
            elements.systemHealth.innerText = "Good";
            elements.systemHealth.parentElement.parentElement.classList.remove('warning', 'critical');
            this.addAlert('info', `System recovered from ${mode} failure`);
        } else {
            // enable
            state.failureMode = mode;
            elements.systemHealth.innerText = mode === 'network' ? "Network Loos" : "Sensor Error";
            elements.systemHealth.parentElement.parentElement.classList.add('critical');
            this.addAlert('critical', `${mode.toUpperCase()} FAILURE DETECTED`);
        }

        // Toggle button visual state
        document.querySelectorAll('.sim-btn').forEach(btn => {
            if (btn.innerText.toLowerCase().includes(mode)) {
                btn.classList.toggle('active-sim');
            } else {
                btn.classList.remove('active-sim');
            }
        });
    },

    toggleDryRun() {
        state.dryRunMode = !state.dryRunMode;
        if(state.dryRunMode) this.addAlert('warning', 'Simulation: Extreme Dry Conditions');
    }
};

// Event Listeners & Interactions
function setupEvents() {
    // Navigation
    elements.navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const targetView = item.dataset.view;
            
            // Toggle active nav
            elements.navItems.forEach(n => n.classList.remove('active'));
            item.classList.add('active');

            // Toggle view
            elements.views.forEach(view => {
                view.classList.add('hidden');
                view.classList.remove('active');
            });
            const activeView = document.getElementById(`${targetView}-view`);
            activeView.classList.remove('hidden');
            activeView.classList.add('active');
        });
    });

    // Pump Toggle
    elements.pumpToggle.addEventListener('change', (e) => {
        simulator.togglePump(e.target.checked);
    });

    // Theme Toggle
    elements.themeToggle.addEventListener('click', () => {
        const html = document.documentElement;
        const currentTheme = html.getAttribute('data-theme');
        const icon = elements.themeToggle.querySelector('i');

        if (currentTheme === 'dark') {
            html.setAttribute('data-theme', 'light');
            icon.classList.replace('fa-moon', 'fa-sun');
        } else {
            html.setAttribute('data-theme', 'dark');
            icon.classList.replace('fa-sun', 'fa-moon');
        }
    });

    // Export Data (Mock CSV)
    elements.exportBtn.addEventListener('click', () => {
        let csvContent = "data:text/csv;charset=utf-8,";
        csvContent += "Time,Moisture(%),Temperature(C),PumpStatus\n";
        
        state.history.labels.forEach((label, index) => {
            const row = [
                label,
                state.history.moistureData[index].toFixed(2),
                state.history.tempData[index].toFixed(2),
                state.isPumpOn ? "ON" : "OFF"
            ].join(",");
            csvContent += row + "\r\n";
        });

        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", "irrigation_data.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    });
}

// Calculator Logic
window.calculateUsage = function() {
    const area = parseFloat(document.getElementById('calc-area').value);
    const cropNeed = parseFloat(document.getElementById('calc-crop').value);
    const efficiency = parseFloat(document.getElementById('calc-efficiency').value) / 100;

    if (!area || !cropNeed || !efficiency) return;

    // Simple Formula: (Crop Need * Area) / Efficiency
    // Note: Crop Need is generic "mm equivalent" or "liters/unit" for this SIM
    // Let's assume input is Liters/Acre/Season for this dummy calc
    const totalLiters = (cropNeed * area * 1000) / efficiency; 
    
    const resultBox = document.getElementById('calc-result');
    const resultNum = document.getElementById('result-liters');
    
    resultBox.classList.remove('hidden');
    
    // Counter Animation
    let current = 0;
    const target = Math.round(totalLiters);
    const step = target / 50;
    
    const countAnim = setInterval(() => {
        current += step;
        if (current >= target) {
            current = target;
            clearInterval(countAnim);
        }
        resultNum.innerText = Math.round(current).toLocaleString();
    }, 20);
};

window.downloadDummyReport = function(type) {
    alert(`Downloading ${type} report... (Simulation)`);
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    initChart();
    setupEvents();
    simulator.start();
});

// Expose simulator for inline HTML onclicks
window.simulator = simulator;
