package com.hobbyvio.hobbyviobackend.controller;

import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.hobbyvio.hobbyviobackend.entity.WorkshopRegistration;
import com.hobbyvio.hobbyviobackend.entity.WorkshopStore;
import com.hobbyvio.hobbyviobackend.repository.WorkshopRegistrationRepository;
import com.hobbyvio.hobbyviobackend.repository.WorkshopStoreRepository;

@RestController
@RequestMapping("/api/workshops")
@CrossOrigin(origins = "*")
public class WorkshopRegistrationController {

    @Autowired
    private WorkshopRegistrationRepository regRepo;

    @Autowired
    private WorkshopStoreRepository workshopStoreRepo;

    @PostMapping("/register")
    @Transactional
    public ResponseEntity<?> registerWorkshop(@RequestBody Map<String, Object> body) {
        Integer userId = Integer.valueOf(body.get("userId").toString());
        Integer listingId = Integer.valueOf(body.get("listingId").toString());

        // 1. Check duplicate booking
        if (regRepo.existsByUserIdAndListingId(userId, listingId)) {
            return ResponseEntity.badRequest().body(Map.of("error", "You are already registered for this workshop."));
        }

        // 2. Find the workshop
        WorkshopStore workshop = workshopStoreRepo.findById(listingId).orElse(null);
        if (workshop == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Workshop not found."));
        }

        // 3. Check & decrement seats_left
        if (workshop.getSeatsLeft() != null) {
            if (workshop.getSeatsLeft() <= 0) {
                return ResponseEntity.badRequest().body(Map.of("error", "Sorry, this workshop is fully booked."));
            }
            workshop.setSeatsLeft(workshop.getSeatsLeft() - 1);
            workshopStoreRepo.save(workshop);
        }

        // 4. Save registration
        WorkshopRegistration saved = regRepo.save(new WorkshopRegistration(userId, listingId));
        return ResponseEntity.ok(Map.of(
            "message", "Seat reserved successfully!",
            "registrationId", saved.getRegistrationId(),
            "seatsLeft", workshop.getSeatsLeft()
        ));
    }

    @GetMapping("/registrations")
    public List<WorkshopRegistration> getAllRegistrations() {
        return regRepo.findAll();
    }
}